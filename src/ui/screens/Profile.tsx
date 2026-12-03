import { useMemo, useState } from 'react';
import { bodyMetrics, dailyTargets, GOAL_LABEL, navyBodyFatPct } from '../../domain/metrics';
import { bodyCompositionSeries } from '../../domain/analytics';
import { ascent } from '../../domain/objective';
import { addDays } from '../../domain/programs';
import { useRank } from '../../data/useRank';
import { RankImage } from '../components/RankImage';
import { AreaLineChart } from '../components/Charts';
import { fmt } from '../../domain/nutrients';
import { prettyDate, todayISO } from '../../domain/dates';
import { useStore } from '../../data/store';
import { NumberField, Segmented } from '../components/Fields';
import { Sheet } from '../components/Sheet';
import { Expandable, MorphIcon } from '../components/Motion';
import { confirmAction } from '../feedback';
import { ProfileForm } from './ProfileForm';
import { AssistantSettingsForm } from './AssistantSettings';
import { agentReady, useAssistant } from '../../agent/settings';
import { signInWithGoogle, signOut, useAuthUser } from '../../firebase/auth';
import { useSession } from '../../firebase/session';
import { PREVIEW } from '../../firebase/app';
import { signOutAndClear } from '../../firebase/sync';
import { getTheme, setTheme, THEMES, type ThemeId } from '../theme';
import { DEFAULT_REMINDERS, isNativeApp, sendTestNotification, syncAllReminders } from '../../native/notifications';
import { openHealthSettings, syncTodayFromHealth } from '../../native/health';
import { LOCALE, setLocale, t } from '../../i18n';
import type { BodyLog, Objective, ReminderSettings } from '../../domain/types';

type BodyMetricTab = 'weight' | 'bodyFat' | 'leanMass';

function BodyEvolutionChart({ logs, fallbackBf, objective }: { logs: BodyLog[]; fallbackBf: number; objective?: Objective }) {
  const [tab, setTab] = useState<BodyMetricTab>('weight');
  const series = useMemo(() => bodyCompositionSeries(logs, fallbackBf).slice(-45), [logs, fallbackBf]);
  if (series.length < 2) {
    return (
      <div className="tiny muted" style={{ marginTop: 12 }}>
        {t('Log at least 2 weigh-ins to chart your body evolution.')}
      </div>
    );
  }

  const bfSeries = series.filter((p) => p.bodyFatPct != null);
  const leanSeries = series.filter((p) => p.leanMassKg != null);

  const data =
    tab === 'weight'
      ? series.map((p) => ({ date: p.date, value: p.avgWeightKg, raw: p.weightKg }))
      : tab === 'bodyFat'
        ? bfSeries.map((p) => ({ date: p.date, value: p.bodyFatPct! }))
        : leanSeries.map((p) => ({ date: p.date, value: p.leanMassKg! }));

  const first = data[0]?.value;
  const last = data[data.length - 1]?.value;
  const delta = first != null && last != null ? last - first : undefined;
  const unit = tab === 'bodyFat' ? '%' : 'kg';
  const color = tab === 'weight' ? 'var(--accent)' : tab === 'bodyFat' ? 'var(--fat)' : 'var(--sea)';
  const target =
    tab === 'weight'
      ? objective?.target.weightKg
      : tab === 'bodyFat'
        ? objective?.target.bodyFatPct
        : undefined;

  return (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
      <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
        <div className="chips">
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={tab === 'weight'} onClick={() => setTab('weight')}>{t('Weight')}</button>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={tab === 'bodyFat'} onClick={() => setTab('bodyFat')}>{t('Body fat')}</button>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={tab === 'leanMass'} onClick={() => setTab('leanMass')}>{t('Lean mass')}</button>
        </div>
        {delta != null && data.length >= 2 && (
          <span className="badge num">
            {delta > 0 ? '+' : ''}{delta.toFixed(1)} {unit}
          </span>
        )}
      </div>
      {data.length >= 2 ? (
        <AreaLineChart
          data={data}
          unit={unit}
          decimals={1}
          color={color}
          target={target}
          targetLabel={target != null ? `${t('Target')} ${fmt(target, 1)} ${unit}` : undefined}
          ariaLabel={tab === 'weight' ? t('Weight trend (7-day avg)') : tab === 'bodyFat' ? t('Body fat trend') : t('Lean mass trend')}
        />
      ) : (
        <div className="tiny muted">{t('Log body fat in at least 2 weigh-ins to see this trend.')}</div>
      )}
    </div>
  );
}

export function ProfileScreen() {
  const rank = useRank();
  const s = useStore();
  const p = s.profile!;
  const m = bodyMetrics(p);
  const targets = dailyTargets(p);
  const [editing, setEditing] = useState(false);
  const [weighIn, setWeighIn] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [theme, setThemeState] = useState<ThemeId>(getTheme);
  const assistant = useAssistant();
  const assistantOn = agentReady(assistant);
  const user = useAuthUser();
  const setLocalMode = useSession((x) => x.setLocalMode);
  const trustedDevice = useSession((x) => x.trustedDevice);
  const setTrustedDevice = useSession((x) => x.setTrustedDevice);
  const [w, setW] = useState<number | ''>(p.weightKg);
  const [bf, setBf] = useState<number | ''>(p.bodyFatPct);
  const [waist, setWaist] = useState<number | ''>('');
  const [neck, setNeck] = useState<number | ''>('');
  const [hip, setHip] = useState<number | ''>('');
  const [healthStatus, setHealthStatus] = useState<string>('');
  const [syncingHealth, setSyncingHealth] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);

  const today = todayISO();
  const rankPaused = !!p.rankPauseUntil && p.rankPauseUntil >= today;
  const navyEst = waist !== '' && neck !== '' ? navyBodyFatPct(p.sex, p.heightCm, Number(waist), Number(neck), hip === '' ? undefined : Number(hip)) : undefined;
  const reminders: ReminderSettings = p.reminders ?? DEFAULT_REMINDERS;
  const supReminderCount = (s.supplements ?? []).filter((x) => !!x.reminderTime).length;
  const todayCheckIn = s.checkIns.find((c) => c.date === today);

  const updateReminders = async (patch: Partial<ReminderSettings>) => {
    const next: ReminderSettings = { ...reminders, ...patch };
    s.setProfile({ ...p, reminders: next });
    await syncAllReminders(next, s.supplements ?? []).catch(() => {});
    confirmAction(t('Reminders updated'));
  };

  const handleHealthSync = async () => {
    setSyncingHealth(true);
    setHealthStatus('');
    try {
      const snap = await syncTodayFromHealth();
      const parts: string[] = [];
      if (snap.restingHr != null) parts.push(`${t('Resting HR')}: ${snap.restingHr} bpm`);
      if (snap.avgHr != null) parts.push(`${t('Avg HR')}: ${snap.avgHr} bpm`);
      if (snap.sleepHours != null) parts.push(`${t('Sleep')}: ${snap.sleepHours} h`);
      if (snap.steps != null) parts.push(`${t('Steps')}: ${snap.steps.toLocaleString()}`);
      if (parts.length > 0) {
        s.saveCheckIn({
          ...(todayCheckIn ?? { date: today }),
          ...(snap.restingHr != null ? { restingHr: snap.restingHr } : {}),
          ...(snap.avgHr != null ? { avgHr: snap.avgHr } : {}),
          ...(snap.sleepHours != null ? { sleepHours: snap.sleepHours } : {}),
          ...(snap.steps != null ? { steps: snap.steps } : {}),
        });
        setHealthStatus(parts.join(' · '));
        confirmAction(t('Health synced'));
      } else {
        setHealthStatus(t('Connected — no new readings in the last 24 h.'));
      }
    } catch (e) {
      setHealthStatus(e instanceof Error ? e.message : t('Could not sync Health Connect.'));
    } finally {
      setSyncingHealth(false);
    }
  };

  const chooseTheme = (id: ThemeId) => {
    setTheme(id);
    setThemeState(id);
    confirmAction(t('Theme updated'));
  };

  const toggleRankPause = () => {
    s.setProfile({ ...p, rankPauseUntil: rankPaused ? undefined : addDays(today, 14) });
  };

  const exportData = () => {
    const { profile, bodyLog, customFoods, customExercises, foodEntries, trainingEntries, objective, activePlan, plannedSessions, nutritionPlan, reviews, checkIns, symptoms, bowelMovements, habits, habitLogs, waterLogs, savedMeals, supplements, supplementLogs, trials, exerciseNotes } = s;
    const blob = new Blob([JSON.stringify({ profile, bodyLog, customFoods, customExercises, foodEntries, trainingEntries, objective, activePlan, plannedSessions, nutritionPlan, reviews, checkIns, symptoms, bowelMovements, habits, habitLogs, waterLogs, savedMeals, supplements, supplementLogs, trials, exerciseNotes }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `micenae-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div>
          <div className="eyebrow">{t('Your measure')}</div>
          <h1 className="h-display">{p.name || t('Profile')}</h1>
        </div>
        <button className="btn" onClick={() => setEditing(true)}>{t('Edit')}</button>
      </div>

      {(() => {
        const a = s.objective ? ascent(s.objective, p) : undefined;
        return (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <a href="#plan" className="row" style={{ textDecoration: 'none', color: 'inherit', gap: 14, padding: 16 }}>
              <RankImage index={rank.index} sex={rank.sex} size={52} />
              <div style={{ flex: 1 }}>
                <div className="eyebrow">{t('Your rank')} · {rank.tierName}</div>
                <div className="h-section">{rank.name}</div>
                <div className="tiny muted">
                  {t('{n} points', { n: Math.floor(rank.points).toLocaleString() })} · {a ? t('{pct}% of the way to your objective', { pct: Math.round(a.progress * 100) }) : t('Set your objective in the Plan tab')}
                </div>
              </div>
            </a>
            <div className="row between" style={{ padding: '10px 16px', borderTop: '1px solid var(--line)', gap: 8 }}>
              <span className="tiny muted">
                {rankPaused ? t('Rank drain paused until {d}', { d: prettyDate(p.rankPauseUntil!) }) : t('Injury, illness or vacation?')}
              </span>
              <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '4px 8px' }} onClick={toggleRankPause}>
                {rankPaused ? t('Resume rank') : t('Pause 14 d')}
              </button>
            </div>
          </div>
        );
      })()}

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('Body')}</h2>
          <button className="btn ghost" onClick={() => setWeighIn(true)}>{t('Log weigh-in')}</button>
        </div>
        <div className="grid3">
          <div className="stat"><div className="k">{t('Weight')}</div><div className="v">{fmt(p.weightKg, 1)} kg</div></div>
          <div className="stat"><div className="k">{t('Body fat')}</div><div className="v">{fmt(p.bodyFatPct, 1)}%</div></div>
          <div className="stat"><div className="k">{t('Height')}</div><div className="v">{p.heightCm} cm</div></div>
          <div className="stat"><div className="k">{t('Lean mass')}</div><div className="v">{fmt(m.leanMassKg, 1)} kg</div></div>
          <div className="stat"><div className="k">FFMI (norm.)</div><div className="v">{fmt(m.ffmiNormalized, 1)}</div></div>
          <div className="stat"><div className="k">{t('BMI')}</div><div className="v">{fmt(m.bmi, 1)}</div></div>
        </div>
        <BodyEvolutionChart logs={s.bodyLog} fallbackBf={p.bodyFatPct} objective={s.objective} />
        {s.bodyLog.length > 1 && (
          <div className="small muted" style={{ marginTop: 8 }}>
            {t('{n} weigh-ins · first {w} kg on {d}', { n: s.bodyLog.length, w: fmt(s.bodyLog[0].weightKg, 1), d: prettyDate(s.bodyLog[0].date) })}
          </div>
        )}
      </section>

      {!s.nutritionPlan && <section className="card">
        <h2 className="h-section" style={{ marginBottom: 10 }}>{t('Daily targets')}</h2>
        <div className="small muted" style={{ marginBottom: 10 }}>{GOAL_LABEL[p.goal]}</div>
        <div className="grid2">
          <div className="stat"><div className="k">{t('Energy')}</div><div className="v">{targets.kcal} kcal</div></div>
          <div className="stat"><div className="k">{t('Protein')}</div><div className="v" style={{ color: 'var(--protein)' }}>{targets.protein} g</div></div>
          <div className="stat"><div className="k">{t('Carbohydrate')}</div><div className="v" style={{ color: 'var(--carbs)' }}>{targets.carbs} g</div></div>
          <div className="stat"><div className="k">{t('Fat')}</div><div className="v" style={{ color: 'var(--fat)' }}>{targets.fat} g</div></div>
        </div>
      </section>}

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('Reminders')}</h2>
          <span className={`badge ${reminders.waterEnabled || supReminderCount > 0 ? 'sea' : ''}`}>
            {reminders.waterEnabled || supReminderCount > 0 ? t('Active') : t('Off')}
          </span>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          <div className="row between" style={{ gap: 8 }}>
            <div>
              <div style={{ fontWeight: 500 }}>{t('Drink water reminders')}</div>
              <div className="tiny muted">
                {reminders.waterEnabled
                  ? t('Every {h} h ({a}:00–{b}:00)', { h: reminders.waterIntervalHours, a: String(reminders.waterStartHour).padStart(2, '0'), b: String(reminders.waterEndHour).padStart(2, '0') })
                  : t('Periodic alerts to stay hydrated')}
              </div>
            </div>
            <button
              type="button"
              className="chip"
              aria-pressed={reminders.waterEnabled}
              onClick={() => updateReminders({ waterEnabled: !reminders.waterEnabled })}
            >
              {reminders.waterEnabled ? t('On') : t('Off')}
            </button>
          </div>
          <Expandable open={reminders.waterEnabled}>
            <div className="row between" style={{ gap: 8, paddingTop: 2 }}>
              <span className="tiny muted">{t('Interval')}</span>
              <div className="chips">
                {[1, 2, 3].map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="chip"
                    style={{ padding: '3px 10px', fontSize: 12 }}
                    aria-pressed={reminders.waterIntervalHours === h}
                    onClick={() => updateReminders({ waterIntervalHours: h })}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
          </Expandable>
          <div className="tiny muted">
            {supReminderCount > 0
              ? t('{n} substance/medication reminders active (edit in Wellbeing → Supplements).', { n: supReminderCount })
              : t('Set daily times for creatine, pitavastatin or other substances in Wellbeing → Supplements.')}
          </div>
          <button
            type="button"
            className="btn block"
            onClick={async () => {
              const ok = await sendTestNotification();
              if (!ok) alert(t('Notification permission was not granted.'));
              else confirmAction(t('Test notification sent'));
            }}
          >
            {t('Send test notification')}
          </button>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('Health Connect')}</h2>
          <span className={`badge ${isNativeApp() ? 'sea' : ''}`}>
            {isNativeApp() ? t('Android') : t('App only')}
          </span>
        </div>
        <p className="small muted" style={{ marginTop: 0 }}>
          {isNativeApp()
            ? t('Sync heart rate, sleep and steps from Samsung Health / Health Connect.')
            : t('Install the Android APK to sync heart rate, sleep and steps from Samsung Health via Health Connect.')}
        </p>
        {syncingHealth && (
          <div className="grid3" style={{ marginBottom: 10 }}>
            <div className="skeleton" style={{ height: 54 }} />
            <div className="skeleton" style={{ height: 54 }} />
            <div className="skeleton" style={{ height: 54 }} />
          </div>
        )}
        {!syncingHealth && todayCheckIn && (todayCheckIn.restingHr != null || todayCheckIn.avgHr != null || todayCheckIn.steps != null) && (
          <div className="grid3" style={{ marginBottom: 10 }}>
            <div className="stat"><div className="k">{t('Resting HR')}</div><div className="v">{todayCheckIn.restingHr != null ? `${todayCheckIn.restingHr} bpm` : '—'}</div></div>
            <div className="stat"><div className="k">{t('Avg HR')}</div><div className="v">{todayCheckIn.avgHr != null ? `${todayCheckIn.avgHr} bpm` : '—'}</div></div>
            <div className="stat"><div className="k">{t('Steps')}</div><div className="v">{todayCheckIn.steps != null ? todayCheckIn.steps.toLocaleString() : '—'}</div></div>
          </div>
        )}
        {healthStatus && <div className="notice small mask-reveal" style={{ marginBottom: 10 }}>{healthStatus}</div>}
        {isNativeApp() && (
          <div className="grid2">
            <button type="button" className="btn primary" disabled={syncingHealth} onClick={handleHealthSync}>
              {syncingHealth ? t('Syncing…') : t('Sync now')}
            </button>
            <button type="button" className="btn" onClick={() => openHealthSettings().catch(() => {})}>
              {t('Permissions')}
            </button>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('Account')}</h2>
          <span className={`badge ${user ? 'sea' : ''}`}>{user ? t('Synced') : t('This device only')}</span>
        </div>
        {PREVIEW ? (
          <p className="small muted" style={{ margin: 0 }}>{t('Preview — data stays in this browser.')}</p>
        ) : user ? (
          <div className="stack" style={{ gap: 10 }}>
            <div className="row between">
              <div className="small" style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{user.displayName ?? t('Signed in')}</div>
                <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
              </div>
              {/* the account keeps the data; only this device's copy is cleared */}
              <button className="btn" onClick={() => signOutAndClear(signOut)}>{t('Sign out')}</button>
            </div>
            <div className="row between" style={{ paddingTop: 10, borderTop: '1px solid var(--line)', gap: 8 }}>
              <div>
                <div className="small" style={{ fontWeight: 500 }}>{t('Trusted device')}</div>
                <div className="tiny muted">
                  {trustedDevice ? t('Skips login prompt when opening the app') : t('Asks to confirm login on every app open')}
                </div>
              </div>
              <button
                type="button"
                className="chip"
                aria-pressed={trustedDevice}
                onClick={() => {
                  const next = !trustedDevice;
                  setTrustedDevice(next);
                  confirmAction(next ? t('Device trusted') : t('Ask every time'));
                }}
              >
                {trustedDevice ? t('Trusted') : t('Ask every time')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="small muted" style={{ marginTop: 0 }}>{t('Back up and sync across devices.')}</p>
            <button className="btn primary block" onClick={() => signInWithGoogle().then(() => setLocalMode(false)).catch((e) => alert(e.message))}>{t('Continue with Google')}</button>
          </>
        )}
      </section>

      {/* Hick's law: progressive disclosure for secondary preferences & destructive data actions */}
      <section className="card">
        <button
          type="button"
          className="row between"
          style={{ width: '100%', background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit' }}
          onClick={() => setShowPrefs((v) => !v)}
          aria-expanded={showPrefs}
        >
          <div>
            <h2 className="h-section">{t('Preferences & data')}</h2>
            <div className="tiny muted">{t('Theme, language, assistant & backup')}</div>
          </div>
          <MorphIcon
            active={showPrefs}
            size={20}
            inactiveIcon={<span style={{ fontSize: 14, color: 'var(--muted)' }}>▾</span>}
            activeIcon={<span style={{ fontSize: 14, color: 'var(--accent)' }}>▴</span>}
          />
        </button>

        <Expandable open={showPrefs}>
          <div className="stack popover-origin-top" style={{ marginTop: 14, gap: 14 }}>
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>{t('Appearance')}</div>
              <div className="chips">
                {THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    className="chip row"
                    aria-pressed={theme === th.id}
                    style={{ gap: 8, padding: '7px 12px' }}
                    onClick={() => chooseTheme(th.id)}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: th.swatch,
                        border: `2px solid ${th.accent}`,
                        display: 'inline-block',
                        flexShrink: 0,
                      }}
                    />
                    {t(th.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="divider" style={{ margin: 0 }} />

            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>{t('Language')}</div>
              <Segmented value={LOCALE} onChange={(v) => v !== LOCALE && setLocale(v)} label={t('Language')}
                options={[{ value: 'en', label: 'English' }, { value: 'pt', label: 'Português (Brasil)' }]} />
            </div>

            <div className="divider" style={{ margin: 0 }} />

            <div>
              <div className="row between" style={{ marginBottom: 8 }}>
                <div className="eyebrow">{t('Assistant')}</div>
                <span className={`badge ${assistantOn ? 'sea' : ''}`}>{assistantOn ? (assistant.provider === 'anthropic' ? 'Claude' : 'OpenAI') : t('Off')}</span>
              </div>
              <button className="btn block" onClick={() => setAssistantOpen(true)}>{assistantOn ? t('Assistant settings') : t('Set up assistant')}</button>
            </div>

            <div className="divider" style={{ margin: 0 }} />

            {/* Fitts's law: safe export is large; destructive erase is smaller and separated */}
            <div className="stack" style={{ gap: 8 }}>
              <div className="eyebrow">{t('Data')}</div>
              <button className="btn block" onClick={() => { exportData(); confirmAction(t('Backup exported')); }}>{t('Export JSON')}</button>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  className="btn ghost danger tiny"
                  style={{ minHeight: 32, padding: '4px 10px' }}
                  onClick={() => confirm(user ? t('Erase ALL your Micenae data, in your account and on this device?') : t('Erase all Micenae data on this device?')) && s.resetAll()}
                >
                  {t('Erase all')}
                </button>
              </div>
            </div>
          </div>
        </Expandable>
      </section>

      {editing && (
        <Sheet title={t('Edit profile')} onClose={() => setEditing(false)}>
          <ProfileForm initial={p} submitLabel={t('Save')} onSubmit={(np) => {
            s.setProfile(np);
            if (np.weightKg !== p.weightKg || np.bodyFatPct !== p.bodyFatPct) s.logBody({ date: todayISO(), weightKg: np.weightKg, bodyFatPct: np.bodyFatPct });
            setEditing(false);
            confirmAction(t('Profile saved'));
          }} />
        </Sheet>
      )}
      {assistantOpen && (
        <Sheet title={t('Assistant')} onClose={() => setAssistantOpen(false)}>
          <AssistantSettingsForm onDone={() => setAssistantOpen(false)} />
        </Sheet>
      )}
      {weighIn && (
        <Sheet title={t('Weigh-in')} onClose={() => setWeighIn(false)}>
          <div className="stack">
            <div className="grid2">
              <NumberField label={t('Weight')} suffix="kg" value={w} onChange={setW} />
              <NumberField label={t('Body fat (optional)')} suffix="%" value={bf} onChange={setBf} />
            </div>
            <div className="eyebrow" style={{ marginTop: 4 }}>{t('US Navy body-fat estimator (optional)')}</div>
            <div className="grid2">
              <NumberField label={t('Waist')} suffix="cm" value={waist} onChange={setWaist} placeholder="82" />
              <NumberField label={t('Neck')} suffix="cm" value={neck} onChange={setNeck} placeholder="38" />
              {p.sex === 'female' && <NumberField label={t('Hip')} suffix="cm" value={hip} onChange={setHip} placeholder="96" />}
            </div>
            {navyEst != null && (
              <div className="notice row between mask-reveal" style={{ gap: 8 }}>
                <span>{t('Estimated body fat: {bf}%', { bf: navyEst })}</span>
                <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 8px' }} onClick={() => setBf(navyEst)}>{t('Use')}</button>
              </div>
            )}
            <button className="btn primary block" disabled={!w} onClick={() => {
              s.logBody({
                date: todayISO(),
                weightKg: Number(w),
                bodyFatPct: bf === '' ? navyEst : Number(bf),
                ...(waist !== '' && { waistCm: Number(waist) }),
                ...(neck !== '' && { neckCm: Number(neck) }),
                ...(hip !== '' && { hipCm: Number(hip) }),
              });
              setWeighIn(false);
              confirmAction(t('Weigh-in logged'));
            }}>{t('Save')}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
