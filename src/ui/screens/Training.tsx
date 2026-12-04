import { useMemo, useState } from 'react';
import type { Exercise, ExerciseKind, TrainingEntry, TrialKind } from '../../domain/types';
import { TRIAL_KINDS } from '../../domain/types';
import { prettyDate, todayISO } from '../../domain/dates';
import { fmt } from '../../domain/nutrients';
import { weeklyMuscleSets, workloadACWR } from '../../domain/weekly';
import {
  latestEvaluationBaselines,
  strengthProgressionByExercise,
  trainingPeriodStats,
  trialSeries,
  weeklyTrainingSeries,
  type AnalyticsPeriod,
} from '../../domain/analytics';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { IconPlus } from '../components/Icons';
import { AreaLineChart, BarTrendChart, shortDateLabel, Sparkline } from '../components/Charts';
import { BodyHeatMap } from '../components/BodyHeatMap';
import { CustomExerciseForm, ExerciseList, TrainingLogSheet, useExercises } from './TrainingLog';
import { CustomWorkoutSheet } from './CustomWorkoutSheet';
import { TrainForDaySheet } from './TrainForDaySheet';
import { MonthlyEvaluationSheet } from './MonthlyEvaluationSheet';
import { describeTraining } from './Diary';
import { SessionSheet, shortPrescription } from './Session';
import { estimateMinutes } from '../../domain/programs';
import { t, tTitle } from '../../i18n';

function TrialSheet({ onClose }: { onClose: () => void }) {
  const saveTrial = useStore((s) => s.saveTrial);
  const [kind, setKind] = useState<TrialKind>('squat_5rm');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const meta = TRIAL_KINDS[kind];

  return (
    <Sheet
      title={t('Log trial')}
      onClose={onClose}
      footer={
        <button
          className="btn primary block"
          disabled={!(Number(value) > 0)}
          onClick={() => {
            saveTrial({ id: uid(), date: todayISO(), kind, value: Number(value), note: note.trim() || undefined });
            onClose();
          }}
        >
          {t('Save')}
        </button>
      }
    >
      <div className="stack">
        <label className="field">
          {t('Assessment')}
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as TrialKind)}>
            {(Object.keys(TRIAL_KINDS) as TrialKind[]).map((k) => (
              <option key={k} value={k}>{t(TRIAL_KINDS[k].label)} ({TRIAL_KINDS[k].unit})</option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Result')} ({meta.unit})
          <input className="input num" type="number" inputMode="decimal" step="any" min={0} value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          {t('Note')}
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional')} />
        </label>
      </div>
    </Sheet>
  );
}

export function Training() {
  const entries = useStore((s) => s.trainingEntries);
  const goal = useStore((s) => s.profile?.goal ?? 'build');
  const trials = useStore((s) => s.trials ?? []);
  const removeTrial = useStore((s) => s.removeTrial);
  const exercises = useExercises();
  const [kind, setKind] = useState<ExerciseKind>('strength');
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [creating, setCreating] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);
  const [evalOpen, setEvalOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [trainForDayOpen, setTrainForDayOpen] = useState(false);
  const [openSession, setOpenSession] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<TrainingEntry | null>(null);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('30d');
  const [selectedLift, setSelectedLift] = useState<string | null>(null);
  const [weeklyMetric, setWeeklyMetric] = useState<'hardSets' | 'minutes' | 'kcal' | 'sessions'>('minutes');
  const today = todayISO();
  const planned = useStore((s) => s.plannedSessions);
  const removePlannedSession = useStore((s) => s.removePlannedSession);
  const plan = useStore((s) => s.activePlan);
  const todays = planned.filter((x) => plan && x.planId === plan.id && x.date === today && x.status !== 'skipped');
  const todaysCustom = planned.filter((x) => x.planId === 'custom' && x.date === today && x.status !== 'skipped');
  const next = planned
    .filter((x) => plan && x.planId === plan.id && x.date > today && x.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const recent = [...entries].sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? ''))).slice(0, 8);

  // Analytics: goal-aware period stats + body heat map + monthly evaluation status
  const evalInfo = useMemo(() => latestEvaluationBaselines(entries, today), [entries, today]);
  const periodStats = useMemo(
    () => trainingPeriodStats(entries, exercises, today, analyticsPeriod, goal),
    [entries, exercises, today, analyticsPeriod, goal],
  );
  const muscleSets = useMemo(() => weeklyMuscleSets(entries, exercises, today), [entries, exercises, today]);
  const acwr = useMemo(() => workloadACWR(entries, today), [entries, today]);
  const strengthProg = useMemo(() => strengthProgressionByExercise(entries), [entries]);
  const activeLift = useMemo(
    () => strengthProg.find((p) => p.exerciseId === selectedLift) ?? strengthProg[0],
    [strengthProg, selectedLift],
  );
  const weeklySeries = useMemo(() => weeklyTrainingSeries(entries, today, 8), [entries, today]);
  const hasWeeklyData = weeklySeries.some((w) => w.sessions > 0);
  const weeklyAvg = useMemo(() => {
    const active = weeklySeries.filter((w) => w.sessions > 0);
    if (!active.length) return 0;
    return active.reduce((s, w) => s + w[weeklyMetric], 0) / active.length;
  }, [weeklySeries, weeklyMetric]);

  // Personal best per trial kind (T-09)
  const bestTrials = useMemo(() => {
    const map = new Map<TrialKind, { best: number; latest: { id: string; date: string; value: number }; count: number }>();
    for (const tr of trials) {
      const lower = TRIAL_KINDS[tr.kind].lowerBetter;
      const cur = map.get(tr.kind);
      if (!cur) {
        map.set(tr.kind, { best: tr.value, latest: tr, count: 1 });
      } else {
        const best = lower ? Math.min(cur.best, tr.value) : Math.max(cur.best, tr.value);
        const latest = tr.date >= cur.latest.date ? tr : cur.latest;
        map.set(tr.kind, { best, latest, count: cur.count + 1 });
      }
    }
    return [...map.entries()];
  }, [trials]);

  return (
    <>
      <h1 className="h-display" style={{ marginBottom: 12 }}>{t('Training')}</h1>

      <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn primary" onClick={() => setTrainForDayOpen(true)}>
          {t('Train for the day')}
        </button>
        <button className="btn" onClick={() => setCustomOpen(true)}>
          <IconPlus width={15} height={15} /> {t('Custom workout')}
        </button>
      </div>

      {todaysCustom.map((x) => (
        <section key={x.id} className="card">
          <div className="row between" style={{ marginBottom: 4 }}>
            <div className="eyebrow">{x.status === 'done' ? t('Done today') : t('Custom workout')}</div>
            {x.status === 'planned' && (
              <button className="btn ghost danger tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => removePlannedSession(x.id)}>
                {t('Delete')}
              </button>
            )}
          </div>
          <div className="h-section" style={{ fontSize: 20 }}>{tTitle(x.title)}</div>
          <ul className="small" style={{ margin: '8px 0 12px', paddingLeft: 0, listStyle: 'none', color: 'var(--ink-2)', lineHeight: 1.7 }}>
            {x.exercises.map((e) => <li key={e.exerciseId}>{t(e.name)} <span className="muted">{shortPrescription(e)}</span></li>)}
          </ul>
          <button className={`btn block ${x.status === 'done' ? '' : 'primary'}`} onClick={() => setOpenSession(x.id)}>
            {x.status === 'done' ? t('View session') : t('Start session · ~{m} min', { m: estimateMinutes(x) })}
          </button>
        </section>
      ))}

      {plan && (
        <section className="card">
          {todays.length ? todays.map((x) => (
            <div key={x.id}>
              <div className="eyebrow">{x.status === 'done' ? t('Done today') : t("Today's session")} · {t('week')} {x.week}</div>
              <div className="h-section" style={{ fontSize: 20 }}>{tTitle(x.title)}</div>
              <ul className="small" style={{ margin: '8px 0 12px', paddingLeft: 0, listStyle: 'none', color: 'var(--ink-2)', lineHeight: 1.7 }}>
                {x.exercises.map((e) => <li key={e.exerciseId}>{t(e.name)} <span className="muted">{shortPrescription(e)}</span></li>)}
              </ul>
              <button className={`btn block ${x.status === 'done' ? '' : 'primary'}`} onClick={() => setOpenSession(x.id)}>
                {x.status === 'done' ? t('View session') : t('Start session · ~{m} min', { m: estimateMinutes(x) })}
              </button>
            </div>
          )) : (
            <div>
              <div className="eyebrow">{t('Rest day')}</div>
              <div className="small muted">{next ? t('Next: {s} — {d}', { s: tTitle(next.title), d: prettyDate(next.date) }) : t('No more sessions planned.')}</div>
              {next && <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => setOpenSession(next.id)}>{t('Preview')}</button>}
            </div>
          )}
        </section>
      )}

      {evalInfo.evalDue && (
        <section className="card" style={{ borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 8%, var(--surface))' }}>
          <div className="row between" style={{ gap: 10 }}>
            <div>
              <div className="eyebrow" style={{ color: 'var(--accent)' }}>{t('Monthly evaluation due')}</div>
              <div className="small" style={{ marginTop: 2 }}>
                {evalInfo.lastEvalDate
                  ? t('Last check {d} — log 1 safe 5–10 rep set per lift to calibrate intensity.', { d: prettyDate(evalInfo.lastEvalDate) })
                  : t('Log 1 safe 5–10 rep set per key lift to calibrate your training intensity score.')}
              </div>
            </div>
            <button type="button" className="btn primary tiny" style={{ flexShrink: 0, minHeight: 36 }} onClick={() => setEvalOpen(true)}>
              {t('Evaluate')}
            </button>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="h-section">{t('Training analytics')}</h2>
            <div className="tiny muted">{t('Volume, calories & muscle coverage map')}</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <span
              className="badge num"
              style={{
                color: periodStats.trainingScore >= 80 ? 'var(--good)' : periodStats.trainingScore >= 50 ? 'var(--carbs)' : 'var(--danger)',
              }}
            >
              {t('Score {n}/100', { n: periodStats.trainingScore })}
            </span>
            <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => setEvalOpen(true)}>
              {t('1RM eval')}
            </button>
          </div>
        </div>
        <div className="chips" style={{ marginBottom: 12 }}>
          {(
            [
              ['7d', t('7 days')],
              ['30d', t('30 days')],
              ['90d', t('90 days')],
              ['all', t('All time')],
            ] as const
          ).map(([p, label]) => (
            <button
              key={p}
              type="button"
              className="chip"
              style={{ padding: '4px 10px', fontSize: 12 }}
              aria-pressed={analyticsPeriod === p}
              onClick={() => setAnalyticsPeriod(p)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid3" style={{ marginBottom: 14, gap: 8 }}>
          <div className="stat">
            <div className="k">{t('Volume')}</div>
            <div className="v num">{fmt(periodStats.totalVolumeKg, 0)} kg</div>
          </div>
          <div className="stat">
            <div className="k">{t('Calories')}</div>
            <div className="v num">{fmt(periodStats.totalKcal, 0)} kcal</div>
          </div>
          <div className="stat">
            <div className="k">{t('Sessions')}</div>
            <div className="v num">{periodStats.sessions}</div>
          </div>
          <div className="stat">
            <div className="k">{t('Sets')}</div>
            <div className="v num">{periodStats.totalSets}</div>
          </div>
          <div className="stat">
            <div className="k">{t('Minutes')}</div>
            <div className="v num">{periodStats.totalMinutes} min</div>
          </div>
          <div className="stat">
            <div className="k">{t('Avg / session')}</div>
            <div className="v num">{periodStats.avgMinutes} min</div>
          </div>
        </div>

        <BodyHeatMap muscleHeat={periodStats.muscleHeat} />
      </section>

      {hasWeeklyData && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2 className="h-section">{t('Training over time')}</h2>
              <div className="tiny muted">
                {t('Last 8 weeks · avg {v}', {
                  v:
                    weeklyMetric === 'minutes'
                      ? `${Math.round(weeklyAvg)} min`
                      : weeklyMetric === 'kcal'
                        ? `${Math.round(weeklyAvg)} kcal`
                        : weeklyMetric === 'hardSets'
                          ? `${Math.round(weeklyAvg)} ${t('sets')}`
                          : `${weeklyAvg.toFixed(1)}`,
                })}
              </div>
            </div>
          </div>
          <div className="chips" style={{ marginBottom: 10 }}>
            <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={weeklyMetric === 'minutes'} onClick={() => setWeeklyMetric('minutes')}>{t('Minutes')}</button>
            <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={weeklyMetric === 'hardSets'} onClick={() => setWeeklyMetric('hardSets')}>{t('Sets')}</button>
            <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={weeklyMetric === 'kcal'} onClick={() => setWeeklyMetric('kcal')}>{t('Calories')}</button>
            <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={weeklyMetric === 'sessions'} onClick={() => setWeeklyMetric('sessions')}>{t('Sessions')}</button>
          </div>
          <BarTrendChart
            data={weeklySeries.map((w) => ({
              key: w.weekStart,
              label: shortDateLabel(w.weekStart),
              fullLabel: t('Week of {d}', { d: prettyDate(w.weekStart) }),
              value: w[weeklyMetric],
            }))}
            unit={weeklyMetric === 'minutes' ? 'min' : weeklyMetric === 'kcal' ? 'kcal' : weeklyMetric === 'hardSets' ? t('sets') : ''}
            color={weeklyMetric === 'hardSets' ? 'var(--sea)' : weeklyMetric === 'kcal' ? 'var(--carbs)' : 'var(--accent)'}
            ariaLabel={t('Training over time')}
          />
        </section>
      )}

      {strengthProg.length > 0 && activeLift && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2 className="h-section">{t('Strength progression')}</h2>
              <div className="tiny muted">{t('Estimated 1RM (Epley) · best {v} kg', { v: fmt(activeLift.best, 1) })}</div>
            </div>
            {activeLift.points.length >= 2 && (
              <span
                className="badge num"
                style={{ color: activeLift.deltaKg > 0 ? 'var(--good)' : activeLift.deltaKg < 0 ? 'var(--danger)' : undefined }}
              >
                {activeLift.deltaKg > 0 ? '+' : ''}{activeLift.deltaKg.toFixed(1)} kg ({activeLift.deltaPct > 0 ? '+' : ''}{activeLift.deltaPct.toFixed(1)}%)
              </span>
            )}
          </div>
          <div className="chips" style={{ marginBottom: 10 }}>
            {strengthProg.slice(0, 8).map((p) => (
              <button
                key={p.exerciseId}
                type="button"
                className="chip"
                style={{ padding: '4px 10px', fontSize: 12 }}
                aria-pressed={activeLift.exerciseId === p.exerciseId}
                onClick={() => setSelectedLift(p.exerciseId)}
              >
                {t(p.exerciseName)}
              </button>
            ))}
          </div>
          {activeLift.points.length >= 2 ? (
            <AreaLineChart
              data={activeLift.points.map((pt) => ({
                date: pt.date,
                value: pt.e1rm,
                label: `${prettyDate(pt.date)} · ${pt.topReps}×${fmt(pt.topWeight, 1)} kg`,
              }))}
              unit="kg"
              decimals={1}
              color="var(--sea)"
              ariaLabel={t('Strength progression')}
            />
          ) : (
            <div className="tiny muted">
              {t('Latest: {v} kg e1RM ({r}×{w} kg). Log another session to see the progression curve.', {
                v: fmt(activeLift.latest, 1),
                r: activeLift.points[0].topReps,
                w: fmt(activeLift.points[0].topWeight, 1),
              })}
            </div>
          )}
        </section>
      )}

      {(muscleSets.length > 0 || acwr.status !== 'none') && (
        <section className="card">
          <div className="card-head">
            <h2 className="h-section">{t('Weekly load & volume')}</h2>
            {acwr.ratio != null && (
              <span className="badge" style={acwr.status === 'high' ? { color: 'var(--danger)' } : undefined}>
                ACWR {acwr.ratio.toFixed(2)}
              </span>
            )}
          </div>
          {acwr.status === 'high' && (
            <div className="notice small" style={{ marginBottom: 10 }}>
              {t('Workload spike (ACWR > 1.5) — keep intensity controlled to avoid overuse injury.')}
            </div>
          )}
          {muscleSets.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              <div className="tiny muted">{t('Hard sets per muscle (last 7 days · target 10–20)')}</div>
              {muscleSets.slice(0, 8).map((m) => (
                <div key={m.group}>
                  <div className="row between tiny" style={{ marginBottom: 3 }}>
                    <span>{t(m.group)}</span>
                    <span className="num">{m.sets}</span>
                  </div>
                  <div className="bar">
                    <span style={{ width: `${Math.min(100, (m.sets / 20) * 100)}%`, background: m.sets >= 10 ? 'var(--good)' : 'var(--accent)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2 className="h-section">{t('The Trials')}</h2>
          <button className="btn ghost tiny" onClick={() => setTrialOpen(true)}><IconPlus width={15} height={15} /> {t('Log')}</button>
        </div>
        {bestTrials.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>
            {t('Baseline strength, endurance and bodyweight tests (5RM lifts, 5 km run, max pull-ups, plank).')}
          </p>
        ) : (
          <ul className="list">
            {bestTrials.map(([k, info]) => {
              const pts = trialSeries(trials, k);
              return (
                <li key={k} className="row between" style={{ padding: '8px 0', borderTop: '1px solid var(--line)', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{t(TRIAL_KINDS[k].label)}</div>
                    <div className="tiny muted">{t('Best: {v} {u}', { v: fmt(info.best, 1), u: TRIAL_KINDS[k].unit })} · {prettyDate(info.latest.date)}</div>
                  </div>
                  {pts.length >= 2 && <Sparkline values={pts.map((p) => p.value)} color="var(--sea)" />}
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge sea num">{fmt(info.latest.value, 1)} {TRIAL_KINDS[k].unit}</span>
                    <button className="btn ghost danger tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => removeTrial(info.latest.id)}>×</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {recent.length > 0 && (
        <section className="card flush">
          <div className="meal-head row between">
            <h2 className="h-section">{t('Recent sessions')}</h2>
            <span className="tiny muted">{t('Tap to edit')}</span>
          </div>
          <ul className="list">
            {recent.map((tr) => (
              <li key={tr.id}>
                <button
                  type="button"
                  className="list-item"
                  style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, cursor: 'pointer' }}
                  onClick={() => setEditingEntry(tr)}
                >
                  <div className="main">
                    <div className="title">{t(tr.exerciseName)}</div>
                    <div className="sub">{prettyDate(tr.date)} · {describeTraining(tr)}{tr.sRpe ? ` · RPE ${tr.sRpe}` : ''}{tr.hrZone ? ` · Z${tr.hrZone}` : ''}</div>
                  </div>
                  <div className="kcal">{tr.kcal}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="row between" style={{ margin: '6px 0 10px' }}>
        <h2 className="h-section">{t('Exercise library')}</h2>
        <button className="btn ghost" onClick={() => setCreating(true)}><IconPlus /> {t('Custom')}</button>
      </div>
      <ExerciseList kind={kind} setKind={setKind} onPick={setPicked} />

      {openSession && <SessionSheet sessionId={openSession} onClose={() => setOpenSession(null)} />}
      {trainForDayOpen && <TrainForDaySheet date={today} onClose={() => setTrainForDayOpen(false)} />}
      {customOpen && (
        <CustomWorkoutSheet
          date={today}
          onClose={() => setCustomOpen(false)}
          onStart={(id) => {
            setCustomOpen(false);
            setOpenSession(id);
          }}
        />
      )}
      {picked && <TrainingLogSheet date={todayISO()} exercise={picked} onClose={() => setPicked(null)} />}
      {editingEntry && <TrainingLogSheet date={editingEntry.date} entry={editingEntry} onClose={() => setEditingEntry(null)} />}
      {evalOpen && <MonthlyEvaluationSheet date={today} onClose={() => setEvalOpen(false)} />}
      {trialOpen && <TrialSheet onClose={() => setTrialOpen(false)} />}
      {creating && (
        <Sheet title={t('New exercise')} onClose={() => setCreating(false)}>
          <CustomExerciseForm kind={kind} onSaved={(e) => { setCreating(false); setKind(e.kind); }} />
        </Sheet>
      )}
    </>
  );
}
