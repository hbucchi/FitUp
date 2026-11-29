import { useMemo, useState } from 'react';
import type { BowelMovement, Symptom, SymptomKind } from '../../domain/types';
import { SYMPTOM_KINDS } from '../../domain/types';
import { addDays, weekday } from '../../domain/programs';
import { prettyDate, todayISO } from '../../domain/dates';
import { recoverySignals } from '../../domain/weekly';
import { habitConsistencySeries, wellbeingSeries } from '../../domain/analytics';
import { useStore } from '../../data/store';
import { agentReady, useAssistant } from '../../agent/settings';
import { IconMic, IconPlus } from '../components/Icons';
import { BarTrendChart } from '../components/Charts';
import { CheckInSheet, checkInSummary } from './CheckIn';
import { SymptomSheet } from './SymptomSheet';
import { BowelSheet, bristolBand, bristolTone } from './BowelSheet';
import { HabitsCard } from './HabitSheet';
import { SupplementsCard } from './SupplementsCard';
import { VoiceLogSheet } from './VoiceLog';
import { cyclePhase } from '../../domain/metrics';
import { t } from '../../i18n';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => t(d).charAt(0));

/** 14 days: sleep as bars (0–10 h), mood as dots (1–5). */
function Trend({ days }: { days: { date: string; sleep?: number; mood?: number }[] }) {
  const W = 300, H = 96, top = 8, base = 72, col = W / days.length;
  const y = (h: number) => base - (Math.min(h, 10) / 10) * (base - top);
  const moodY = (m: number) => base - ((m - 1) / 4) * (base - top);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={t('Sleep and mood, last 14 days')}>
      <line x1="0" x2={W} y1={y(7)} y2={y(7)} stroke="var(--line)" strokeDasharray="3 3" />
      <text x={W} y={y(7) - 3} textAnchor="end" fontSize="9" fill="var(--muted)">{t('7 h')}</text>
      {days.map((d, i) => (
        <g key={d.date}>
          {d.sleep != null && (
            <rect x={i * col + col * 0.22} y={y(d.sleep)} width={col * 0.56} height={base - y(d.sleep)} rx="2"
              fill={d.sleep < 6 ? 'var(--danger)' : 'var(--accent)'} opacity="0.85" />
          )}
          {d.mood != null && <circle cx={i * col + col / 2} cy={moodY(d.mood)} r="3.2" fill="var(--sea)" stroke="var(--surface)" strokeWidth="1.2" />}
          <text x={i * col + col / 2} y={H - 6} textAnchor="middle" fontSize="9" fill={i === days.length - 1 ? 'var(--accent)' : 'var(--muted)'}>{DAY[weekday(d.date)]}</text>
        </g>
      ))}
    </svg>
  );
}

export function Wellbeing() {
  const today = todayISO();
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const checkIns = useStore((s) => s.checkIns);
  const symptoms = useStore((s) => s.symptoms);
  const bowel = useStore((s) => s.bowelMovements ?? []);
  const habits = useStore((s) => s.habits ?? []);
  const habitLogs = useStore((s) => s.habitLogs ?? []);
  const assistantOn = agentReady(useAssistant());
  const [modal, setModal] = useState<'checkin' | 'symptom' | 'bowel' | 'voice' | { edit: Symptom } | { bowel: BowelMovement } | null>(null);
  const [showDigestion, setShowDigestion] = useState(false);
  const [trendView, setTrendView] = useState<'sleep' | 'energy' | 'stress' | 'soreness'>('sleep');

  const cycle = profile?.cycleTracking ? cyclePhase(profile.cycleStarts, today) : undefined;
  const logPeriodStart = () => {
    if (!profile) return;
    const prev = profile.cycleStarts ?? [];
    if (prev.includes(today)) return;
    setProfile({ ...profile, cycleStarts: [...prev, today].sort() });
  };

  const todayCheckIn = checkIns.find((c) => c.date === today);
  const todaySymptoms = symptoms.filter((s) => s.date === today).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const days = useMemo(() => wellbeingSeries(checkIns, today, 14), [checkIns, today]);
  const habitTrend = useMemo(() => habitConsistencySeries(habits, habitLogs, today, 14), [habits, habitLogs, today]);
  const habitAvgPct = useMemo(
    () => (habitTrend.length ? Math.round(habitTrend.reduce((s, d) => s + d.pct, 0) / habitTrend.length) : 0),
    [habitTrend],
  );
  const rec = useMemo(() => recoverySignals(checkIns, today, symptoms), [checkIns, symptoms, today]);
  const month = symptoms.filter((s) => s.date >= addDays(today, -30) && s.date < today).sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''));
  const counts = (Object.keys(SYMPTOM_KINDS) as SymptomKind[])
    .map((k) => [k, month.filter((s) => s.kind === k).length] as const)
    .filter(([, n]) => n > 0);

  // bowel habits, last 7 days (today included)
  const todayBowel = bowel.filter((b) => b.date === today).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const week = bowel.filter((b) => b.date > addDays(today, -7) && b.date <= today);
  const lastDate = bowel.map((b) => b.date).filter((d) => d <= today).sort().pop();
  const daysSince = lastDate ? Math.round((Date.parse(today) - Date.parse(lastDate)) / 86400000) : undefined;
  const avgType = week.length ? week.reduce((s, b) => s + b.bristol, 0) / week.length : undefined;
  const bowelRow = (b: BowelMovement) => (
    <li key={b.id}>
      <button className="list-item" onClick={() => setModal({ bowel: b })}>
        <div className="main">
          <div className="title">{t('Bowel movement')}</div>
          <div className="sub">{[b.time, b.note].filter(Boolean).join(' · ')}</div>
        </div>
        <span className="badge" style={{ color: bristolTone(b.bristol) }}>{t('Type {n}', { n: b.bristol })}</span>
      </button>
    </li>
  );

  const row = (s: Symptom, withDate = false) => (
    <li key={s.id}>
      <button className="list-item" onClick={() => setModal({ edit: s })}>
        <div className="main">
          <div className="title">{t(SYMPTOM_KINDS[s.kind])}{s.bodyPart ? ` · ${s.bodyPart}` : ''}</div>
          <div className="sub">{[withDate ? prettyDate(s.date) : '', s.time, s.note].filter(Boolean).join(' · ')}</div>
        </div>
        <span className="badge" style={s.severity >= 4 ? { color: 'var(--danger)' } : undefined}>{s.severity}/5</span>
      </button>
    </li>
  );

  return (
    <>
      <h1 className="h-display" style={{ marginBottom: 14 }}>{t('Wellbeing')}</h1>

      {assistantOn && (
        <button className="btn primary block" style={{ marginBottom: 10 }} onClick={() => setModal('voice')}><IconMic /> {t('Tell the assistant')}</button>
      )}
      <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn" onClick={() => setModal('checkin')}>{todayCheckIn ? t('Edit check-in') : t('Check-in')}</button>
        <button className="btn" onClick={() => setModal('symptom')}><IconPlus /> {t('Symptom')}</button>
      </div>

      <HabitsCard date={today} />
      <SupplementsCard date={today} />

      {profile?.cycleTracking && (
        <section className="card">
          <div className="card-head">
            <h2 className="h-section">{t('Cycle')}</h2>
            <button className="btn ghost tiny" onClick={logPeriodStart}>{t('Log period start')}</button>
          </div>
          {cycle ? (
            <>
              <div className="small">
                <strong>{t('Day {n}', { n: cycle.day })}</strong> · {t(cycle.phase === 'menstrual' ? 'Menstrual' : cycle.phase === 'follicular' ? 'Follicular' : cycle.phase === 'ovulatory' ? 'Ovulatory' : 'Luteal')}
              </div>
              {cycle.phase === 'luteal' && (
                <div className="tiny muted" style={{ marginTop: 4 }}>{t('Luteal phase: temporary water retention is normal when evaluating scale weight.')}</div>
              )}
            </>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>{t('Tap “Log period start” on day 1 to track cycle phases.')}</p>
          )}
        </section>
      )}

      <section className="card flush">
        <div className="meal-head"><h2 className="h-section">{t('Today')}</h2></div>
        <div className="empty" style={{ color: todayCheckIn ? 'var(--ink-2)' : undefined }}>
          {todayCheckIn ? checkInSummary(todayCheckIn) || t('Checked in') : t('No check-in yet.')}
        </div>
        {todaySymptoms.length > 0 && <ul className="list">{todaySymptoms.map((s) => row(s))}</ul>}
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('14 days')}</h2>
          {trendView === 'sleep' && (
            <span className="tiny muted"><span style={{ color: 'var(--accent)' }}>■</span> {t('sleep ·')} <span style={{ color: 'var(--sea)' }}>●</span> {t('mood')}</span>
          )}
        </div>
        <div className="chips" style={{ marginBottom: 10 }}>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendView === 'sleep'} onClick={() => setTrendView('sleep')}>{t('Sleep & mood')}</button>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendView === 'energy'} onClick={() => setTrendView('energy')}>{t('Energy')}</button>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendView === 'stress'} onClick={() => setTrendView('stress')}>{t('Stress')}</button>
          <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendView === 'soreness'} onClick={() => setTrendView('soreness')}>{t('Soreness')}</button>
        </div>
        {trendView === 'sleep' ? (
          <Trend days={days} />
        ) : (
          <BarTrendChart
            data={days.map((d) => {
              const v = d[trendView] ?? 0;
              const barColor =
                trendView === 'energy'
                  ? v >= 4 ? 'var(--good)' : v > 0 && v <= 2 ? 'var(--danger)' : 'var(--sea)'
                  : v >= 4 ? 'var(--danger)' : 'var(--carbs)';
              return {
                key: d.date,
                label: DAY[weekday(d.date)],
                fullLabel: prettyDate(d.date),
                value: v,
                color: barColor,
              };
            })}
            maxOverride={5}
            formatValue={(v) => (v > 0 ? `${v}/5` : '—')}
            ariaLabel={t('14 days')}
          />
        )}
        {rec.checkIns > 0 && (
          <div className="grid3" style={{ marginTop: 10 }}>
            <div className="stat"><div className="k">{t('Sleep · 7 d')}</div><div className="v">{rec.sleepAvg != null ? `${rec.sleepAvg.toFixed(1)} h` : '—'}</div></div>
            <div className="stat"><div className="k">{t('Mood')}</div><div className="v">{rec.moodAvg != null ? rec.moodAvg.toFixed(1) : '—'}</div></div>
            <div className="stat"><div className="k">{t('Energy')}</div><div className="v">{rec.energyAvg != null ? rec.energyAvg.toFixed(1) : '—'}</div></div>
          </div>
        )}
      </section>

      {habits.length > 0 && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2 className="h-section">{t('Habit consistency')}</h2>
              <div className="tiny muted num">{t('14-day avg: {pct}%', { pct: habitAvgPct })}</div>
            </div>
          </div>
          <BarTrendChart
            data={habitTrend.map((d) => ({
              key: d.date,
              label: DAY[weekday(d.date)],
              fullLabel: `${prettyDate(d.date)} · ${d.done}/${d.total}`,
              value: d.pct,
              color: d.pct === 100 ? 'var(--good)' : 'var(--accent)',
            }))}
            maxOverride={100}
            formatValue={(v) => `${Math.round(v)}%`}
            ariaLabel={t('Habit consistency')}
          />
        </section>
      )}

      {month.length > 0 && (
        <section className="card flush">
          <div className="meal-head"><h2 className="h-section">{t('Last 30 days')}</h2></div>
          <div className="chips" style={{ padding: '0 16px 10px' }}>
            {counts.map(([k, n]) => <span key={k} className="badge">{t(SYMPTOM_KINDS[k])} ×{n}</span>)}
          </div>
          <ul className="list">{month.slice(0, 12).map((s) => row(s, true))}</ul>
        </section>
      )}

      <section className="card">
        <div className="card-head" style={{ marginBottom: showDigestion ? 10 : 0 }}>
          <h2 className="h-section">{t('Digestion')}</h2>
          <div className="row" style={{ gap: 2 }}>
            <button className="btn ghost tiny" onClick={() => setModal('bowel')}><IconPlus width={15} height={15} /> {t('Log')}</button>
            <button className="btn ghost tiny" onClick={() => setShowDigestion((s) => !s)}>{showDigestion ? t('Hide') : t('Show')}</button>
          </div>
        </div>
        {showDigestion ? (
          <>
            {bowel.length > 0 ? (
              <>
                <div className="grid3">
                  <div className="stat"><div className="k">{t('Bowel movements')}</div><div className="v">{week.length}</div></div>
                  <div className="stat"><div className="k">{t('Average type')}</div><div className="v" style={{ color: avgType != null ? bristolTone(Math.round(avgType)) : undefined }}>{avgType != null ? avgType.toFixed(1) : '—'}</div></div>
                  <div className="stat"><div className="k">{t('Last')}</div><div className="v">{daysSince == null ? '—' : daysSince === 0 ? t('Today') : t('{n} d ago', { n: daysSince })}</div></div>
                </div>
                {avgType != null && <div className="tiny muted" style={{ marginTop: 8 }}>{bristolBand(Math.round(avgType))} · {t('types 3–4 are the healthy range')}</div>}
                {daysSince != null && daysSince >= 3 && <div className="notice small" style={{ marginTop: 8 }}>{t('{n} days without a bowel movement — more water, fibre and a walk help.', { n: daysSince })}</div>}
                {todayBowel.length > 0 && <ul className="list" style={{ marginTop: 10, borderTop: '1px solid var(--line)' }}>{todayBowel.map(bowelRow)}</ul>}
              </>
            ) : (
              <p className="muted small" style={{ margin: 0 }}>{t('Nothing logged yet.')}</p>
            )}
          </>
        ) : (
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {daysSince == null ? t('Bowel log and 7-day summary') : daysSince === 0 ? t('Last logged today') : t('Last logged {n} d ago', { n: daysSince })}
          </p>
        )}
      </section>

      {modal === 'checkin' && <CheckInSheet date={today} onClose={() => setModal(null)} />}
      {modal === 'symptom' && <SymptomSheet date={today} onClose={() => setModal(null)} />}
      {modal === 'voice' && <VoiceLogSheet date={today} onClose={() => setModal(null)} placeholder={t('Slept 6 h, headache this afternoon, cramp in my left calf')} />}
      {modal === 'bowel' && <BowelSheet date={today} onClose={() => setModal(null)} />}
      {modal && typeof modal === 'object' && 'edit' in modal && <SymptomSheet date={modal.edit.date} symptom={modal.edit} onClose={() => setModal(null)} />}
      {modal && typeof modal === 'object' && 'bowel' in modal && <BowelSheet date={modal.bowel.date} entry={modal.bowel} onClose={() => setModal(null)} />}
    </>
  );
}
