import { useMemo, useState } from 'react';
import { useRank } from '../../data/useRank';
import type { BowelMovement, FoodEntry, Meal, TrainingEntry } from '../../domain/types';
import { MEALS, MEAL_LABEL } from '../../domain/types';
import { averageNutrients, fmt, sumNutrients } from '../../domain/nutrients';
import { dailyWaterTargetMl } from '../../domain/metrics';
import { dailyNutritionSeries } from '../../domain/analytics';
import { addDays, estimateMinutes } from '../../domain/programs';
import { mealForNow, nowHHMM, prettyDate, shiftDate, todayISO } from '../../domain/dates';
import { uid, useStore } from '../../data/store';
import { sessionsOn, targetsFor } from '../../data/planSelectors';
import { SessionSheet } from './Session';
import { CheckInSheet, checkInSummary } from './CheckIn';
import { BowelSheet, bristolTone } from './BowelSheet';
import { HabitsCard } from './HabitSheet';
import { SavedMealsSheet } from './SavedMealsSheet';
import { IconChevron, IconMic, IconPlus } from '../components/Icons';
import { BarTrendChart, shortDateLabel } from '../components/Charts';
import { MacroBar, MacroLine, Ring } from '../components/Macros';
import { NutrientTable } from '../components/NutrientTable';
import { Expandable } from '../components/Motion';
import { confirmAction } from '../feedback';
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
  | { kind: 'saved'; meal: Meal }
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
  const waterLogs = useStore((s) => s.waterLogs ?? []);
  const addWater = useStore((s) => s.addWater);
  const addFoodEntries = useStore((s) => s.addFoodEntries);
  const saveSavedMeal = useStore((s) => s.saveSavedMeal);
  const savedMeals = useStore((s) => s.savedMeals ?? []);
  const [date, setDate] = useState(todayISO());
  const [modal, setModal] = useState<Modal>(null);
  const [showMicros, setShowMicros] = useState(false);
  const [microRange, setMicroRange] = useState<'today' | '7d'>('today');
  const [trendMetric, setTrendMetric] = useState<'kcal' | 'protein' | 'carbs' | 'fat' | 'waterMl'>('kcal');

  const food = useMemo(() => allFood.filter((e) => e.date === date), [allFood, date]);
  const yesterday = useMemo(() => shiftDate(date, -1), [date]);
  const yesterdayFood = useMemo(() => allFood.filter((e) => e.date === yesterday), [allFood, yesterday]);
  const training = useMemo(() => allTraining.filter((e) => e.date === date), [allTraining, date]);
  const dayBowel = useMemo(() => allBowel.filter((b) => b.date === date).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '')), [allBowel, date]);
  const totals = useMemo(() => sumNutrients(food.map((e) => e.nutrients)), [food]);
  const trendSeries = useMemo(() => dailyNutritionSeries(allFood, waterLogs, date, 14), [allFood, waterLogs, date]);
  const hasTrendData = trendSeries.some((d) => d.logged || d.waterMl > 0);
  const weekMicros = useMemo(() => {
    const byDay: Record<string, FoodEntry[]> = {};
    const from = addDays(date, -6);
    for (const e of allFood) {
      if (e.date >= from && e.date <= date) (byDay[e.date] ??= []).push(e);
    }
    const dayTotals = Object.values(byDay).map((list) => sumNutrients(list.map((e) => e.nutrients)));
    return { days: dayTotals.length, avg: averageNutrients(dayTotals) };
  }, [allFood, date]);

  const burned = training.reduce((s, tr) => s + tr.kcal, 0);
  const trainingMin = training.reduce((s, tr) => s + tr.durationMin, 0);
  // Planned sessions are already part of your targets (activity level). Extra activity — a walk,
  // a run — adds what it burns above resting.
  const extra = training.filter((tr) => !tr.planSessionId).reduce((s, tr) => s + (tr.netKcal ?? Math.round(tr.kcal * 0.85)), 0);
  const nutritionPlan = useStore((s) => s.nutritionPlan);
  const plannedSessions = useStore((s) => s.plannedSessions);
  const checkIn = useStore((s) => s.checkIns.find((c) => c.date === date));
  const targets = useMemo(() => targetsFor({ profile, nutritionPlan, plannedSessions }, date), [profile, nutritionPlan, plannedSessions, date]);
  const planned = useMemo(() => sessionsOn({ plannedSessions }, date), [plannedSessions, date]);
  const byTime = (a: { time?: string }, b: { time?: string }) => (a.time ?? '').localeCompare(b.time ?? '');

  // Hydration (N-01)
  const waterLog = waterLogs.find((w) => w.date === date);
  const waterMl = waterLog?.ml ?? 0;
  const waterTarget = dailyWaterTargetMl(profile.weightKg, trainingMin);
  const waterPct = Math.min(100, Math.round((waterMl / waterTarget) * 100));

  // Caffeine & Alcohol/other calories clarity (N-07)
  const macroKcal = (totals.protein ?? 0) * 4 + (totals.carbs ?? 0) * 4 + (totals.fat ?? 0) * 9;
  const alcoholOtherKcal = Math.round((totals.kcal ?? 0) - macroKcal);
  const highCaffeine = (totals.caffeine ?? 0) > 400;

  // Peri-workout fueling prompt (N-06)
  const plannedMin = planned.reduce((s, ps) => s + estimateMinutes(ps), 0);
  const postProteinG = Math.round(profile.weightKg * 0.4);

  const copyYesterday = (meal: Meal) => {
    const src = yesterdayFood.filter((e) => e.meal === meal);
    if (!src.length) return;
    const time = nowHHMM();
    addFoodEntries(src.map((e) => ({ ...e, id: uid(), date, time, via: 'manual' })));
    confirmAction(t('Meal copied'));
  };

  const saveCurrentMeal = (meal: Meal, items: FoodEntry[]) => {
    const def = `${MEAL_LABEL[meal]} (${items.length})`;
    const name = prompt(t('Name this saved meal'), def)?.trim();
    if (!name) return;
    saveSavedMeal({
      id: uid(),
      name,
      servings: 1,
      createdAt: new Date().toISOString(),
      items: items.map((e) => ({
        foodId: e.foodId,
        foodName: e.foodName,
        quantity: e.quantity,
        unit: e.unit,
        grams: e.grams,
        nutrients: e.nutrients,
      })),
    });
    confirmAction(t('Meal saved'));
  };

  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" aria-label={t('Previous day')} onClick={() => setDate((d) => shiftDate(d, -1))}><IconChevron dir="left" /></button>
        <div style={{ textAlign: 'center' }}>
          <div className="h-display" style={{ fontSize: 24 }}>{prettyDate(date)}</div>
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
        {alcoholOtherKcal > 50 && (
          <div className="tiny muted" style={{ marginTop: 8 }}>
            {t('Includes ≈ {n} kcal from alcohol or unattributed calories.', { n: alcoholOtherKcal })}
          </div>
        )}
        {highCaffeine && (
          <div className="tiny" style={{ marginTop: 6, color: 'var(--danger)' }}>
            {t('Caffeine is {n} mg today — above the 400 mg daily guideline.', { n: Math.round(totals.caffeine ?? 0) })}
          </div>
        )}
      </section>

      {planned.map((ps) => (
        <div key={ps.id} className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 14 }}>
          <button className="list-item" onClick={() => setModal({ kind: 'session', id: ps.id })}>
            <div className="main">
              <div className="eyebrow">{ps.status === 'done' ? t('Session completed') : t('Planned session')}</div>
              <div className="title" style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700 }}>{tTitle(ps.title)}</div>
              <div className="sub">{t('{n} exercises · week {w}', { n: ps.exercises.length, w: ps.week })}</div>
            </div>
            <span className={`badge ${ps.status === 'done' ? 'sea' : ''}`}>{ps.status === 'done' ? t('Done') : t('Open')}</span>
          </button>
          <div className="tiny muted" style={{ padding: '0 16px 12px' }}>
            {plannedMin > 60
              ? t('Fueling: carbs 1–3 h before, 30–60 g/h during, and ~{p} g protein after.', { p: postProteinG })
              : t('Fueling: carbs before training and ~{p} g protein afterward.', { p: postProteinG })}
          </div>
        </div>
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
          const hasYesterday = items.length === 0 && yesterdayFood.some((e) => e.meal === meal);
          return (
            <div key={meal} style={{ borderTop: meal === 'breakfast' ? 0 : '1px solid var(--line)' }}>
              <div className="meal-head">
                <div>
                  <h3 className="h-section">{MEAL_LABEL[meal]}</h3>
                  {items.length > 0 && <div className="tiny muted num">{Math.round(kcal)} kcal</div>}
                </div>
                <div className="row" style={{ gap: 2 }}>
                  {items.length > 0 && (
                    <button className="btn ghost tiny" style={{ padding: '4px 8px', minHeight: 0 }} onClick={() => saveCurrentMeal(meal, items)}>
                      {t('Save meal')}
                    </button>
                  )}
                  {savedMeals.length > 0 && (
                    <button className="btn ghost tiny" style={{ padding: '4px 8px', minHeight: 0 }} onClick={() => setModal({ kind: 'saved', meal })}>
                      {t('Saved')}
                    </button>
                  )}
                  <button className="btn ghost" onClick={() => setModal({ kind: 'add', meal })} aria-label={t('Add to {meal}', { meal: MEAL_LABEL[meal] })}><IconPlus /></button>
                </div>
              </div>
              {items.length === 0 ? (
                <div className="empty row between" style={{ gap: 8 }}>
                  <span>{t('Nothing logged.')}</span>
                  {hasYesterday && (
                    <button className="chip" style={{ padding: '3px 10px', fontSize: 12 }} onClick={() => copyYesterday(meal)}>
                      {t('Copy yesterday')}
                    </button>
                  )}
                </div>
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

      <section className="card" aria-label={t('Hydration')}>
        <div className="card-head" style={{ marginBottom: 8 }}>
          <div>
            <h3 className="h-section">{t('Hydration')}</h3>
            <div className="tiny muted num">{(waterMl / 1000).toFixed(2)} / {(waterTarget / 1000).toFixed(2)} L · {waterPct}%</div>
          </div>
          <button
            type="button"
            className="chip"
            aria-pressed={!!waterLog?.electrolytes}
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={() => addWater(date, 0, !waterLog?.electrolytes)}
          >
            {t('Electrolytes')}
          </button>
        </div>
        <div className="bar" style={{ height: 8, marginBottom: 10 }}>
          <span style={{ width: `${waterPct}%`, background: 'var(--sea)' }} />
        </div>
        <div className="row between" style={{ gap: 8 }}>
          <div className="chips">
            <button type="button" className="chip" onClick={() => { addWater(date, 250); confirmAction('+250 ml'); }}>+250 ml</button>
            <button type="button" className="chip" onClick={() => { addWater(date, 500); confirmAction('+500 ml'); }}>+500 ml</button>
            {waterMl > 0 && <button type="button" className="chip" onClick={() => addWater(date, -250)}>−250</button>}
          </div>
          <button className="btn ghost tiny" style={{ minHeight: 0, padding: '4px 8px', color: 'var(--muted)' }} onClick={() => setModal({ kind: 'bowel' })}>
            {t('Digestion')}{dayBowel.length ? ` (${dayBowel.length})` : ''}
          </button>
        </div>
        {dayBowel.length > 0 && (
          <div className="chips" style={{ marginTop: 8 }}>
            {dayBowel.map((b) => (
              <button key={b.id} type="button" className="chip" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setModal({ kind: 'bowel', entry: b })}>
                <span style={{ color: bristolTone(b.bristol) }}>{t('Type {n}', { n: b.bristol })}</span>{b.time ? ` · ${b.time}` : ''}
              </button>
            ))}
          </div>
        )}
      </section>

      {hasTrendData && (() => {
        const isWater = trendMetric === 'waterMl';
        const loggedDays = trendSeries.filter((d) => (isWater ? d.waterMl > 0 : d.logged));
        const avgVal = loggedDays.length ? loggedDays.reduce((s, d) => s + d[trendMetric], 0) / loggedDays.length : 0;
        const targetVal =
          trendMetric === 'kcal'
            ? targets.kcal
            : trendMetric === 'protein'
              ? targets.protein
              : trendMetric === 'carbs'
                ? targets.carbs
                : trendMetric === 'fat'
                  ? targets.fat
                  : waterTarget;
        const color =
          trendMetric === 'kcal'
            ? 'var(--accent)'
            : trendMetric === 'protein'
              ? 'var(--protein)'
              : trendMetric === 'carbs'
                ? 'var(--carbs)'
                : trendMetric === 'fat'
                  ? 'var(--fat)'
                  : 'var(--sea)';
        const unit = trendMetric === 'kcal' ? 'kcal' : trendMetric === 'waterMl' ? 'ml' : 'g';
        return (
          <section className="card" aria-label={t('14-day nutrition trend')}>
            <div className="card-head">
              <div>
                <h3 className="h-section">{t('14-day trend')}</h3>
                <div className="tiny muted num">
                  {t('Avg {v} · {n} d logged', {
                    v: isWater ? `${(avgVal / 1000).toFixed(2)} L` : `${Math.round(avgVal)} ${unit}`,
                    n: loggedDays.length,
                  })}
                </div>
              </div>
            </div>
            <div className="chips" style={{ marginBottom: 10 }}>
              <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendMetric === 'kcal'} onClick={() => setTrendMetric('kcal')}>{t('Calories')}</button>
              <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendMetric === 'protein'} onClick={() => setTrendMetric('protein')}>{t('Protein')}</button>
              <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendMetric === 'carbs'} onClick={() => setTrendMetric('carbs')}>{t('Carbs')}</button>
              <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendMetric === 'fat'} onClick={() => setTrendMetric('fat')}>{t('Fat')}</button>
              <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12 }} aria-pressed={trendMetric === 'waterMl'} onClick={() => setTrendMetric('waterMl')}>{t('Water')}</button>
            </div>
            <BarTrendChart
              data={trendSeries.map((d) => ({
                key: d.date,
                label: shortDateLabel(d.date),
                fullLabel: prettyDate(d.date),
                value: d[trendMetric],
              }))}
              unit={unit}
              color={color}
              target={targetVal}
              targetLabel={isWater ? `${(targetVal / 1000).toFixed(1)} L` : `${targetVal} ${unit}`}
              formatValue={isWater ? (v) => `${(v / 1000).toFixed(2)} L` : undefined}
              ariaLabel={t('14-day nutrition trend')}
            />
          </section>
        );
      })()}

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
        <div className="card-head" style={{ marginBottom: showMicros ? 10 : 4 }}>
          <h3 className="h-section">{t('Nutrient detail')}</h3>
          <button className="btn ghost" onClick={() => setShowMicros((s) => !s)}>{showMicros ? t('Hide') : t('Show')}</button>
        </div>
        {!showMicros && <p className="muted small" style={{ margin: 0 }}>{t('Vitamins and minerals')}</p>}
        <Expandable open={showMicros}>
          <div>
            <div className="chips" style={{ marginBottom: 10 }}>
              <button type="button" className="chip" aria-pressed={microRange === 'today'} onClick={() => setMicroRange('today')}>{t('Today')}</button>
              <button type="button" className="chip" aria-pressed={microRange === '7d'} onClick={() => setMicroRange('7d')}>
                {t('7-day avg')} ({weekMicros.days} d)
              </button>
            </div>
            {(microRange === 'today' ? food.length : weekMicros.days) ? (
              <>
                <NutrientTable
                  n={microRange === 'today' ? totals : weekMicros.avg}
                  profile={profile}
                  highlightLow={microRange === '7d'}
                />
                <p className="tiny muted">{t('% of personalized RDA · amber = low (<70% 7-day avg)')}</p>
              </>
            ) : (
              <p className="muted small">{t('Nothing logged yet.')}</p>
            )}
          </div>
        </Expandable>
      </section>

      {modal?.kind === 'add' && <AddFoodSheet date={date} meal={modal.meal} onClose={() => setModal(null)} />}
      {modal?.kind === 'edit' && <AddFoodSheet date={date} meal={modal.entry.meal} entry={modal.entry} onClose={() => setModal(null)} />}
      {modal?.kind === 'saved' && <SavedMealsSheet date={date} meal={modal.meal} onClose={() => setModal(null)} />}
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
