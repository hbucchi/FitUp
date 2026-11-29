import { useMemo, useState } from 'react';
import { useRank } from '../../data/useRank';
import type { BowelMovement, FoodEntry, Meal, TrainingEntry } from '../../domain/types';
import { MEALS, MEAL_LABEL } from '../../domain/types';
import { fmt, sumNutrients } from '../../domain/nutrients';
import { mealForNow, prettyDate, shiftDate, todayISO } from '../../domain/dates';
import { useStore } from '../../data/store';
import { sessionsOn, targetsFor } from '../../data/planSelectors';
import { SessionSheet } from './Session';
import { CheckInSheet, checkInSummary } from './CheckIn';
import { BowelSheet, bristolTone } from './BowelSheet';
import { HabitsCard } from './HabitSheet';
import { IconChevron, IconMic, IconPlus } from '../components/Icons';
import { MacroBar, MacroLine, Ring } from '../components/Macros';
import { NutrientTable } from '../components/NutrientTable';
import { AddFoodSheet } from './AddFood';
import { VoiceLogSheet } from './VoiceLog';
import { ExercisePickerSheet, TrainingLogSheet } from './TrainingLog';
import { SEED_EXERCISES } from '../../domain/exercises';
import { t, tTitle } from '../../i18n';

const QUICK = [
  { id: 'ex:walk-brisk', label: t('Walk') },
  { id: 'ex:run', label: t('Run') },
  { id: 'ex:cycle', label: t('Cycle') },
  { id: 'ex:swim', label: t('Swim') },
  { id: 'ex:hike', label: t('Hike') },
];

type Modal =
  | { kind: 'add'; meal: Meal }
  | { kind: 'edit'; entry: FoodEntry }
  | { kind: 'voice' }
  | { kind: 'exercise' }
  | { kind: 'edit-training'; entry: TrainingEntry }
  | { kind: 'session'; id: string }
  | { kind: 'quick'; exerciseId: string }
  | { kind: 'checkin' }
  | { kind: 'bowel'; entry?: BowelMovement }
  | null;

export function Diary() {
  const rank = useRank();
  const profile = useStore((s) => s.profile)!;
  const allFood = useStore((s) => s.foodEntries);
  const allTraining = useStore((s) => s.trainingEntries);
  const allBowel = useStore((s) => s.bowelMovements ?? []);
  const [date, setDate] = useState(todayISO());
  const [modal, setModal] = useState<Modal>(null);
  const [showMicros, setShowMicros] = useState(false);

  const food = useMemo(() => allFood.filter((e) => e.date === date), [allFood, date]);
  const training = useMemo(() => allTraining.filter((e) => e.date === date), [allTraining, date]);
  const dayBowel = useMemo(() => allBowel.filter((b) => b.date === date).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')), [allBowel, date]);
  const totals = useMemo(() => sumNutrients(food.map((e) => e.nutrients)), [food]);
  const burned = training.reduce((s, tr) => s + tr.kcal, 0);
  // Planned sessions are already part of your targets (activity level). Extra activity — a walk,
  // a run — adds what it burns above resting.
  const extra = training.filter((tr) => !tr.planSessionId).reduce((s, tr) => s + (tr.netKcal ?? Math.round(tr.kcal * 0.85)), 0);
  const nutritionPlan = useStore((s) => s.nutritionPlan);
  const plannedSessions = useStore((s) => s.plannedSessions);
  const checkIn = useStore((s) => s.checkIns.find((c) => c.date === date));
  const targets = useMemo(() => targetsFor({ profile, nutritionPlan, plannedSessions }, date), [profile, nutritionPlan, plannedSessions, date]);
  const planned = useMemo(() => sessionsOn({ plannedSessions }, date), [plannedSessions, date]);
  const byTime = (a: { time?: string }, b: { time?: string }) => (a.time ?? '').localeCompare(b.time ?? '');

  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" aria-label={t('Previous day')} onClick={() => setDate((d) => shiftDate(d, -1))}><IconChevron dir="left" /></button>
        <div style={{ textAlign: 'center' }}>
          <div className="h-display" style={{ fontSize: 26 }}>{prettyDate(date)}</div>
          {date !== todayISO() && <button className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => setDate(todayISO())}>{t('Back to today')}</button>}
        </div>
        <button className="icon-btn" aria-label={t('Next day')} onClick={() => setDate((d) => shiftDate(d, 1))}><IconChevron /></button>
      </div>

      <button className="card list-item" style={{ borderRadius: 'var(--radius)', border: '1px solid var(--line)', marginBottom: 14 }}
        onClick={() => setModal({ kind: 'checkin' })} aria-label={t('Check-in')}>
        <div className="main">
          <div className="eyebrow">{t('Check-in')}</div>
          <div className="small">{checkIn ? checkInSummary(checkIn) || t('Logged') : <span className="muted">{t('Sleep, mood, energy')}</span>}</div>
        </div>
        {checkIn ? <span className="badge sea">{t('Done')}</span> : <IconPlus width={18} height={18} style={{ color: 'var(--accent)' }} />}
      </button>

      <HabitsCard date={date} compact />

      <section className="card" aria-label={t('Daily summary')}>
        <div className="row" style={{ gap: 18 }}>
          <Ring value={totals.kcal ?? 0} target={targets.kcal} burned={extra} />
          <div className="stack" style={{ gap: 6, flex: 1 }}>
            <div className="row between small"><span className="muted">{t('Target')}</span><span className="num">{targets.kcal}</span></div>
            <div className="row between small"><span className="muted">{t('Eaten')}</span><span className="num">{Math.round(totals.kcal ?? 0)}</span></div>
            <div className="row between small"><span className="muted">{t('Extra activity')}</span><span className="num">+{extra}</span></div>
            <div className="divider" style={{ margin: '2px 0' }} />
            <div className="row between small"><span className="muted">{t('Fiber')}</span><span className="num">{fmt(totals.fiber)} / {targets.fiber} g</span></div>
          </div>
        </div>
        {targets.dayType && (
          <div className="tiny muted" style={{ marginTop: 10 }}>
            {targets.dayType === 'training' ? t('Training day') : t('Rest day')}
          </div>
        )}
        <div className="macro-bars" style={{ marginTop: 16 }}>
          <MacroBar label={t('Protein')} value={totals.protein ?? 0} target={targets.protein} color="var(--protein)" />
          <MacroBar label={t('Carbs')} value={totals.carbs ?? 0} target={targets.carbs} color="var(--carbs)" />
          <MacroBar label={t('Fat')} value={totals.fat ?? 0} target={targets.fat} color="var(--fat)" />
        </div>
      </section>

      {planned.map((ps) => (
        <button key={ps.id} className="card list-item" style={{ borderRadius: 'var(--radius)', border: '1px solid var(--line)', marginBottom: 14 }}
          onClick={() => setModal({ kind: 'session', id: ps.id })}>
          <div className="main">
            <div className="eyebrow">{ps.status === 'done' ? t('Session completed') : t('Planned session')}</div>
            <div className="title" style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 600 }}>{tTitle(ps.title)}</div>
            <div className="sub">{t('{n} exercises · week {w}', { n: ps.exercises.length, w: ps.week })}</div>
          </div>
          <span className={`badge ${ps.status === 'done' ? 'sea' : ''}`}>{ps.status === 'done' ? t('Done') : t('Open')}</span>
        </button>
      ))}

      <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn primary" onClick={() => setModal({ kind: 'voice' })}><IconMic /> {t('Speak a meal')}</button>
        <button className="btn" onClick={() => setModal({ kind: 'add', meal: mealForNow() })}><IconPlus /> {t('Add food')}</button>
      </div>

      <section className="card flush" aria-label={t('Meals')}>
        {MEALS.map((meal) => {
          const items = food.filter((e) => e.meal === meal).sort(byTime);
          const isOptional = meal === 'pre-workout' || meal === 'post-workout';
          if (isOptional && items.length === 0) return null;
          const kcal = items.reduce((s, e) => s + (e.nutrients.kcal ?? 0), 0);
          return (
            <div key={meal} style={{ borderTop: meal === 'breakfast' ? 0 : '1px solid var(--line)' }}>
              <div className="meal-head">
                <div>
                  <h3 className="h-section">{MEAL_LABEL[meal]}</h3>
                  {items.length > 0 && <div className="tiny muted num">{Math.round(kcal)} kcal</div>}
                </div>
                <button className="btn ghost" onClick={() => setModal({ kind: 'add', meal })} aria-label={t('Add to {meal}', { meal: MEAL_LABEL[meal] })}><IconPlus /></button>
              </div>
              {items.length === 0 ? (
                <div className="empty">{t('Nothing logged.')}</div>
              ) : (
                <ul className="list">
                  {items.map((e) => (
                    <li key={e.id}>
                      <button className="list-item" onClick={() => setModal({ kind: 'edit', entry: e })}>
                        <div className="main">
                          <div className="title">{e.foodName}</div>
                          <div className="sub">
                            {fmt(e.quantity, e.quantity % 1 ? 1 : 0)} {e.unit === 'g' ? 'g' : `× ${e.unit}`}
                            {e.unit !== 'g' && <> ({Math.round(e.grams)} g)</>}
                            {e.time && <> · {e.time}</>} · <MacroLine n={e.nutrients} />
                          </div>
                        </div>
                        <div className="kcal">{Math.round(e.nutrients.kcal ?? 0)}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        <div className="row" style={{ padding: '4px 16px 12px', gap: 6 }}>
          {(['pre-workout', 'post-workout'] as Meal[]).filter((m) => !food.some((e) => e.meal === m)).map((m) => (
            <button key={m} className="chip" onClick={() => setModal({ kind: 'add', meal: m })}>+ {MEAL_LABEL[m]}</button>
          ))}
        </div>
      </section>

      <section className="card flush" aria-label={t('Training')}>
        <div className="meal-head">
          <div>
            <h3 className="h-section">{t('Training')}</h3>
            {training.length > 0 && (
              <div className="tiny muted num">
                {t('≈ {n} kcal burned', { n: burned })} · <span style={{ color: 'var(--accent)' }}>+{t('{n} points', { n: (rank.summary.byDate.get(date) ?? 0).toFixed(1) })}</span>
              </div>
            )}
          </div>
          <button className="btn ghost" onClick={() => setModal({ kind: 'exercise' })} aria-label={t('Log exercise')}><IconPlus /></button>
        </div>
        <div className="chips" style={{ padding: '0 16px 10px' }}>
          {QUICK.map((q) => (
            <button key={q.id} className="chip" onClick={() => setModal({ kind: 'quick', exerciseId: q.id })}>+ {q.label}</button>
          ))}
        </div>
        {training.length === 0 ? (
          <div className="empty">{t('No training logged.')}</div>
        ) : (
          <ul className="list">
            {[...training].sort(byTime).map((tr) => (
              <li key={tr.id}>
                <button className="list-item" onClick={() => setModal({ kind: 'edit-training', entry: tr })}>
                  <div className="main">
                    <div className="title">{t(tr.exerciseName)}</div>
                    <div className="sub">{describeTraining(tr)}</div>
                  </div>
                  <div className="kcal">{tr.kcal}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h3 className="h-section">{t('Nutrient detail')}</h3>
          <button className="btn ghost" onClick={() => setShowMicros((s) => !s)}>{showMicros ? t('Hide') : t('Show')}</button>
        </div>
        {showMicros ? (
          food.length ? <><NutrientTable n={totals} /><p className="tiny muted">{t('% of Daily Value')}</p></> : <p className="muted small">{t('Nothing logged yet.')}</p>
        ) : (
          <p className="muted small" style={{ margin: 0 }}>{t('Vitamins and minerals')}</p>
        )}
      </section>

      <div className="row between" style={{ padding: '2px 4px 10px' }}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="tiny muted">{t('Digestion')}</span>
          {dayBowel.map((b) => (
            <button key={b.id} type="button" className="chip" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setModal({ kind: 'bowel', entry: b })}>
              <span style={{ color: bristolTone(b.bristol) }}>{t('Type {n}', { n: b.bristol })}</span>{b.time ? ` · ${b.time}` : ''}
            </button>
          ))}
        </div>
        <button className="btn ghost tiny" style={{ minHeight: 0, padding: '4px 8px', color: 'var(--muted)' }} onClick={() => setModal({ kind: 'bowel' })}>
          <IconPlus width={14} height={14} /> {t('Log')}
        </button>
      </div>

      {modal?.kind === 'add' && <AddFoodSheet date={date} meal={modal.meal} onClose={() => setModal(null)} />}
      {modal?.kind === 'edit' && <AddFoodSheet date={date} meal={modal.entry.meal} entry={modal.entry} onClose={() => setModal(null)} />}
      {modal?.kind === 'voice' && <VoiceLogSheet date={date} onClose={() => setModal(null)} />}
      {modal?.kind === 'exercise' && <ExercisePickerSheet date={date} onClose={() => setModal(null)} />}
      {modal?.kind === 'edit-training' && <TrainingLogSheet date={date} entry={modal.entry} onClose={() => setModal(null)} />}
      {modal?.kind === 'checkin' && <CheckInSheet date={date} onClose={() => setModal(null)} />}
      {modal?.kind === 'bowel' && <BowelSheet date={date} entry={modal.entry} onClose={() => setModal(null)} />}
      {modal?.kind === 'session' && <SessionSheet sessionId={modal.id} onClose={() => setModal(null)} />}
      {modal?.kind === 'quick' && (
        <TrainingLogSheet date={date} exercise={SEED_EXERCISES.find((e) => e.id === modal.exerciseId)} onClose={() => setModal(null)} />
      )}
    </>
  );
}

export function describeTraining(tr: TrainingEntry): string {
  if (tr.kind === 'strength' && tr.sets?.length) {
    const vol = tr.sets.reduce((s, x) => s + x.reps * x.weightKg, 0);
    const reps = tr.sets.map((s) => s.reps);
    const same = reps.every((r) => r === reps[0]);
    const top = Math.max(...tr.sets.map((s) => s.weightKg));
    return `${tr.sets.length} × ${same ? reps[0] : reps.join('/')}${top > 0 ? ` @ ${fmt(top)} kg` : ''}${vol > 0 ? ` · ${Math.round(vol)} kg ${t('volume')}` : ''}`;
  }
  return `${tr.durationMin} min${tr.distanceKm ? ` · ${fmt(tr.distanceKm, 1)} km` : ''}${tr.time ? ` · ${tr.time}` : ''}`;
}
