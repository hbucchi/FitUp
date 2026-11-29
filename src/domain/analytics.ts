import type { BodyLog, CheckIn, FoodEntry, Habit, HabitLog, TrainingEntry, TrialKind, TrialResult, WaterLog } from './types';
import { addDays } from './programs';
import { startOfWeek } from './reschedule';
import { rollingWeightAverage } from './metrics';

export interface DailyNutritionPoint {
  date: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  logged: boolean;
}

/** Daily nutrition & hydration totals over a rolling window ending on `endDate` (inclusive). */
export function dailyNutritionSeries(
  foodEntries: FoodEntry[],
  waterLogs: WaterLog[],
  endDate: string,
  days = 14,
): DailyNutritionPoint[] {
  const start = addDays(endDate, -(days - 1));
  const foodByDay = new Map<string, { kcal: number; protein: number; carbs: number; fat: number; count: number }>();
  for (const e of foodEntries) {
    if (e.date < start || e.date > endDate) continue;
    const cur = foodByDay.get(e.date) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 };
    cur.kcal += e.nutrients.kcal ?? 0;
    cur.protein += e.nutrients.protein ?? 0;
    cur.carbs += e.nutrients.carbs ?? 0;
    cur.fat += e.nutrients.fat ?? 0;
    cur.count += 1;
    foodByDay.set(e.date, cur);
  }
  const waterByDay = new Map<string, number>();
  for (const w of waterLogs) {
    if (w.date < start || w.date > endDate) continue;
    waterByDay.set(w.date, w.ml);
  }

  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    const f = foodByDay.get(date);
    const waterMl = waterByDay.get(date) ?? 0;
    return {
      date,
      kcal: Math.round(f?.kcal ?? 0),
      protein: Math.round(f?.protein ?? 0),
      carbs: Math.round(f?.carbs ?? 0),
      fat: Math.round(f?.fat ?? 0),
      waterMl,
      logged: (f?.count ?? 0) > 0,
    };
  });
}

export interface BodyCompositionPoint {
  date: string;
  weightKg: number;
  avgWeightKg: number;
  bodyFatPct?: number;
  leanMassKg?: number;
  fatMassKg?: number;
}

/** Sorted body-composition history with 7-day rolling weight average and derived lean/fat mass. */
export function bodyCompositionSeries(bodyLog: BodyLog[], fallbackBodyFatPct?: number): BodyCompositionPoint[] {
  if (!bodyLog.length) return [];
  const sorted = [...bodyLog].sort((a, b) => a.date.localeCompare(b.date));
  const rolling = rollingWeightAverage(sorted);
  return sorted.map((b, i) => {
    const bf = b.bodyFatPct;
    const effectiveBf = bf ?? fallbackBodyFatPct;
    const leanMassKg = effectiveBf != null ? Math.round(b.weightKg * (1 - effectiveBf / 100) * 10) / 10 : undefined;
    const fatMassKg = leanMassKg != null ? Math.round((b.weightKg - leanMassKg) * 10) / 10 : undefined;
    return {
      date: b.date,
      weightKg: b.weightKg,
      avgWeightKg: rolling[i]?.avgKg ?? b.weightKg,
      bodyFatPct: bf,
      leanMassKg,
      fatMassKg,
    };
  });
}

export interface StrengthPoint {
  date: string;
  e1rm: number;
  topWeight: number;
  topReps: number;
  sets: number;
}

export interface ExerciseProgression {
  exerciseId: string;
  exerciseName: string;
  points: StrengthPoint[];
  latest: number;
  best: number;
  deltaKg: number;
  deltaPct: number;
}

const epley = (kg: number, reps: number) => Math.round(kg * (1 + reps / 30) * 10) / 10;

/** Per-exercise estimated 1RM progression over time (best set per day). */
export function strengthProgressionByExercise(entries: TrainingEntry[]): ExerciseProgression[] {
  const byEx = new Map<string, { name: string; byDay: Map<string, StrengthPoint> }>();
  for (const tr of entries) {
    if (tr.kind !== 'strength' || !tr.sets?.length) continue;
    const valid = tr.sets.filter((s) => s.weightKg > 0 && s.reps > 0);
    if (!valid.length) continue;
    let bestSet = valid[0];
    let bestVal = epley(bestSet.weightKg, bestSet.reps);
    for (const s of valid) {
      const val = epley(s.weightKg, s.reps);
      if (val > bestVal) {
        bestVal = val;
        bestSet = s;
      }
    }
    let rec = byEx.get(tr.exerciseId);
    if (!rec) {
      rec = { name: tr.exerciseName, byDay: new Map() };
      byEx.set(tr.exerciseId, rec);
    }
    const existing = rec.byDay.get(tr.date);
    if (!existing || bestVal > existing.e1rm) {
      rec.byDay.set(tr.date, {
        date: tr.date,
        e1rm: bestVal,
        topWeight: bestSet.weightKg,
        topReps: bestSet.reps,
        sets: (existing?.sets ?? 0) + valid.length,
      });
    } else {
      existing.sets += valid.length;
    }
  }

  const out: ExerciseProgression[] = [];
  for (const [exerciseId, rec] of byEx.entries()) {
    const points = [...rec.byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
    if (!points.length) continue;
    const first = points[0].e1rm;
    const latest = points[points.length - 1].e1rm;
    const best = Math.max(...points.map((p) => p.e1rm));
    const deltaKg = Math.round((latest - first) * 10) / 10;
    const deltaPct = first > 0 ? Math.round(((latest - first) / first) * 1000) / 10 : 0;
    out.push({ exerciseId, exerciseName: rec.name, points, latest, best, deltaKg, deltaPct });
  }

  return out.sort((a, b) => {
    const multiDiff = (b.points.length >= 2 ? 1 : 0) - (a.points.length >= 2 ? 1 : 0);
    if (multiDiff !== 0) return multiDiff;
    const lastA = a.points[a.points.length - 1].date;
    const lastB = b.points[b.points.length - 1].date;
    return lastB.localeCompare(lastA) || b.points.length - a.points.length;
  });
}

export interface WeeklyTrainingPoint {
  weekStart: string;
  sessions: number;
  minutes: number;
  hardSets: number;
  kcal: number;
}

/** Weekly training aggregates for the last `weeks` Monday-starting weeks including `today`. */
export function weeklyTrainingSeries(entries: TrainingEntry[], today: string, weeks = 8): WeeklyTrainingPoint[] {
  const currentWeek = startOfWeek(today);
  const firstWeek = addDays(currentWeek, -(weeks - 1) * 7);
  const buckets = new Map<string, WeeklyTrainingPoint>();
  for (let i = 0; i < weeks; i++) {
    const ws = addDays(firstWeek, i * 7);
    buckets.set(ws, { weekStart: ws, sessions: 0, minutes: 0, hardSets: 0, kcal: 0 });
  }

  const sessionDays = new Map<string, Set<string>>();
  for (const tr of entries) {
    if (tr.date < firstWeek || tr.date > today) continue;
    const ws = startOfWeek(tr.date);
    const b = buckets.get(ws);
    if (!b) continue;
    b.minutes += tr.durationMin;
    b.kcal += tr.kcal;
    if (tr.kind === 'strength' && tr.sets?.length) b.hardSets += tr.sets.length;
    const key = tr.planSessionId ?? `${tr.date}:${tr.id}`;
    const set = sessionDays.get(ws) ?? new Set<string>();
    set.add(key);
    sessionDays.set(ws, set);
  }

  for (const [ws, set] of sessionDays.entries()) {
    const b = buckets.get(ws);
    if (b) b.sessions = set.size;
  }

  return [...buckets.values()];
}

/** Chronological trial results for a given benchmark kind. */
export function trialSeries(trials: TrialResult[], kind: TrialKind): { date: string; value: number }[] {
  return trials
    .filter((tr) => tr.kind === kind)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((tr) => ({ date: tr.date, value: tr.value }));
}

export interface HabitConsistencyPoint {
  date: string;
  done: number;
  total: number;
  pct: number;
}

/** Daily habit completion percentage over the last `days` ending on `endDate`. */
export function habitConsistencySeries(
  habits: Habit[],
  habitLogs: HabitLog[],
  endDate: string,
  days = 14,
): HabitConsistencyPoint[] {
  const start = addDays(endDate, -(days - 1));
  const ids = new Set(habits.map((h) => h.id));
  const total = ids.size;
  const byDate = new Map<string, string[]>();
  for (const l of habitLogs) {
    if (l.date >= start && l.date <= endDate) byDate.set(l.date, l.done);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    const done = total > 0 ? (byDate.get(date) ?? []).filter((id) => ids.has(id)).length : 0;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { date, done, total, pct };
  });
}

export interface WellbeingPoint {
  date: string;
  sleep?: number;
  mood?: number;
  energy?: number;
  stress?: number;
  soreness?: number;
}

/** Daily check-in signals over the last `days` ending on `endDate`. */
export function wellbeingSeries(checkIns: CheckIn[], endDate: string, days = 14): WellbeingPoint[] {
  const start = addDays(endDate, -(days - 1));
  const byDate = new Map(checkIns.map((c) => [c.date, c]));
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    const c = byDate.get(date);
    return {
      date,
      sleep: c?.sleepHours,
      mood: c?.mood,
      energy: c?.energy,
      stress: c?.stress,
      soreness: c?.soreness,
    };
  });
}
