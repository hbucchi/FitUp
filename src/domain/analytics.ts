import type { BodyLog, CheckIn, FoodEntry, Goal, Habit, HabitLog, StrengthSet, TrainingEntry, TrialKind, TrialResult, WaterLog } from './types';
import { addDays } from './programs';
import { startOfWeek } from './reschedule';
import { rollingWeightAverage } from './metrics';
import { MUSCLE_GROUPS, PART_BY_ID, musclesForExercise, type MuscleGroupId, type MusclePartId } from './muscles';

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

export type AnalyticsPeriod = '7d' | '30d' | '90d' | 'all';
export type MuscleHeatStatus = 'red' | 'amber' | 'green';

export interface MuscleVolumeLandmark {
  /** Minimum Effective Volume (stimulating fractional sets / week for growth). */
  mev: number;
  /** Optimal weekly target (MAV — 100% score for build/hypertrophy). */
  opt: number;
  /** Evidence-based rep range sweet spot for this muscle group. */
  repRange: string;
  /** Relative contribution weight to the overall 0–100 training score. */
  weight: number;
}

/**
 * Per-muscle weekly stimulating fractional set landmarks (Pelland et al. 2025,
 * Baz-Valle et al. 2022, Schoenfeld et al. 2017, RP Volume Landmarks).
 */
export const MUSCLE_VOLUME_LANDMARKS: Record<MuscleGroupId, MuscleVolumeLandmark> = {
  back:       { mev: 10, opt: 16, repRange: '6–15',  weight: 1.3 },
  quads:      { mev: 8,  opt: 14, repRange: '6–15',  weight: 1.3 },
  chest:      { mev: 8,  opt: 14, repRange: '6–15',  weight: 1.2 },
  shoulders:  { mev: 8,  opt: 14, repRange: '8–20',  weight: 1.1 },
  glutes:     { mev: 6,  opt: 12, repRange: '6–15',  weight: 1.2 },
  triceps:    { mev: 6,  opt: 12, repRange: '8–15',  weight: 0.9 },
  biceps:     { mev: 6,  opt: 10, repRange: '8–15',  weight: 0.9 },
  hamstrings: { mev: 6,  opt: 10, repRange: '6–12',  weight: 1.1 },
  calves:     { mev: 6,  opt: 10, repRange: '10–20', weight: 0.7 },
  core:       { mev: 6,  opt: 10, repRange: '10–20', weight: 0.8 },
  adductors:  { mev: 4,  opt: 8,  repRange: '8–15',  weight: 0.6 },
  forearms:   { mev: 4,  opt: 8,  repRange: '10–20', weight: 0.6 },
};

/** Goal-adjusted volume multiplier (hypertrophy vs recomp vs fat-loss muscle retention). */
export const GOAL_VOLUME_FACTOR: Record<Goal, number> = {
  build: 1.0,
  recomp: 0.7,
  cut: 0.55,
};

/** Safe submaximal 1RM estimate (Epley formula). */
export function estimateE1rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return Math.round(weightKg * (1 + Math.min(reps, 30) / 30) * 10) / 10;
}

export interface EvaluationSummary {
  /** Latest e1RM per exerciseId (prefers latest monthly evaluation; falls back to 90d best). */
  e1rmByExercise: Map<string, number>;
  /** Exercises that have an explicit monthly evaluation baseline. */
  evaluatedIds: Set<string>;
  /** Most recent date of any evaluation entry (YYYY-MM-DD). */
  lastEvalDate?: string;
  /** Days since last monthly evaluation (undefined if never evaluated). */
  daysSinceEval?: number;
  /** True when user should perform a monthly safe strength evaluation (>= 30d or never). */
  evalDue: boolean;
}

/**
 * Resolve each exercise's reference e1RM from the user's latest monthly safe evaluation
 * (falling back to best 90-day e1RM for exercises not yet evaluated).
 */
export function latestEvaluationBaselines(entries: TrainingEntry[], today: string): EvaluationSummary {
  const evalByEx = new Map<string, { date: string; e1rm: number }>();
  const best90ByEx = new Map<string, number>();
  const cut90 = addDays(today, -90);
  let lastEvalDate: string | undefined;
  let hasStrength = false;

  for (const tr of entries) {
    if (tr.kind !== 'strength' || !tr.sets?.length || tr.date > today) continue;
    hasStrength = true;
    const topE1rm = Math.max(0, ...tr.sets.map((s) => estimateE1rm(s.weightKg, s.reps)));
    if (topE1rm <= 0) continue;

    if (tr.evaluation) {
      if (!lastEvalDate || tr.date > lastEvalDate) lastEvalDate = tr.date;
      const prev = evalByEx.get(tr.exerciseId);
      if (!prev || tr.date >= prev.date) {
        evalByEx.set(tr.exerciseId, { date: tr.date, e1rm: topE1rm });
      }
    }
    if (tr.date >= cut90) {
      best90ByEx.set(tr.exerciseId, Math.max(best90ByEx.get(tr.exerciseId) ?? 0, topE1rm));
    }
  }

  const e1rmByExercise = new Map<string, number>();
  const evaluatedIds = new Set<string>();
  for (const [id, v] of best90ByEx.entries()) e1rmByExercise.set(id, v);
  for (const [id, v] of evalByEx.entries()) {
    e1rmByExercise.set(id, v.e1rm);
    evaluatedIds.add(id);
  }

  const daysSinceEval = lastEvalDate
    ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastEvalDate)) / 86400000))
    : undefined;

  return {
    e1rmByExercise,
    evaluatedIds,
    lastEvalDate,
    daysSinceEval,
    evalDue: hasStrength && (daysSinceEval == null || daysSinceEval >= 30),
  };
}

/**
 * Deterministic set quality multiplier (0.0–1.0) combining relative load (% of e1RM),
 * rep range (Schoenfeld 2021), and proximity to failure (Robinson 2024/2026).
 */
export function setQualityMultiplier(
  set: StrengthSet,
  baselineE1rmKg: number,
  isBodyweight = false,
): number {
  if (set.reps <= 0) return 0;

  let qLoad = 1.0;
  if (!isBodyweight && baselineE1rmKg > 0 && set.weightKg > 0) {
    const pct = set.weightKg / baselineE1rmKg;
    if (pct >= 0.65) qLoad = 1.0;
    else if (pct >= 0.5) qLoad = 0.75;
    else if (pct >= 0.35) qLoad = 0.4;
    else qLoad = 0.15;
  } else if (!isBodyweight && baselineE1rmKg > 0 && set.weightKg <= 0) {
    qLoad = 0.15;
  }

  let qReps = 1.0;
  if (set.reps >= 5 && set.reps <= 20) qReps = 1.0;
  else if ((set.reps >= 3 && set.reps <= 4) || (set.reps >= 21 && set.reps <= 30)) qReps = 0.85;
  else if (set.reps <= 2) qReps = 0.65;
  else qReps = 0.5;

  let qEffort = 0.9;
  if (set.rir != null) {
    if (set.rir <= 2) qEffort = 1.0;
    else if (set.rir === 3) qEffort = 0.85;
    else if (set.rir === 4) qEffort = 0.6;
    else qEffort = 0.25;
  }

  return Math.round(qLoad * qReps * qEffort * 1000) / 1000;
}

export interface MuscleHeatEntry {
  groupId: MuscleGroupId;
  label: string;
  /** Stimulating fractional sets (load/rep/effort-weighted, high=1, med=0.5, low=0.33). */
  effectiveSets: number;
  /** Goal-scaled MEV sets for the period. */
  mevSets: number;
  /** Goal-scaled optimal (MAV) sets for the period. */
  targetSets: number;
  /** 0–100 muscle training score for the period. */
  score: number;
  /** Recommended rep range for this muscle group. */
  repRange: string;
  /** True if volume exceeds ~1.4x optimal (approaching MRV / recovery limit). */
  overMRV: boolean;
  status: MuscleHeatStatus;
  lastDate?: string;
}

export interface TrainingPeriodSummary {
  period: AnalyticsPeriod;
  goal: Goal;
  /** Weighted overall 0–100 muscle training score across all 12 muscle groups. */
  trainingScore: number;
  sessions: number;
  activeDays: number;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: number;
  totalKcal: number;
  totalMinutes: number;
  avgMinutes: number;
  muscleHeat: MuscleHeatEntry[];
}

/**
 * Aggregate training statistics (volume, calories, sets, sessions, duration),
 * overall 0–100 goal-aware muscle training score, and Red / Amber / Green muscle heat map.
 */
export function trainingPeriodStats(
  entries: TrainingEntry[],
  exercises: { id: string; group: string; equipment?: string }[],
  today: string,
  period: AnalyticsPeriod,
  goal: Goal = 'build',
): TrainingPeriodSummary {
  const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : undefined;
  const from = days ? addDays(today, -(days - 1)) : undefined;
  const filtered = entries.filter((e) => e.date <= today && (!from || e.date >= from));

  const exById = new Map(exercises.map((e) => [e.id, e]));
  const baselines = latestEvaluationBaselines(entries, today);
  const sessionKeys = new Set<string>();
  const activeDates = new Set<string>();
  let totalSets = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  let totalKcal = 0;
  let totalMinutes = 0;

  const effSetsByGroup = new Map<MuscleGroupId, number>();
  const lastDateByGroup = new Map<MuscleGroupId, string>();

  for (const tr of filtered) {
    activeDates.add(tr.date);
    sessionKeys.add(tr.planSessionId ?? `${tr.date}:${tr.kind}`);
    totalKcal += tr.kcal;
    totalMinutes += tr.durationMin;

    if (tr.kind === 'strength' && tr.sets?.length) {
      const ex = exById.get(tr.exerciseId);
      const isBw = ex?.equipment === 'Bodyweight' || ex?.equipment === 'Band';
      const baseE1rm = baselines.e1rmByExercise.get(tr.exerciseId) ?? 0;

      let stimulatingSets = 0;
      totalSets += tr.sets.length;
      for (const s of tr.sets) {
        totalReps += s.reps;
        totalVolumeKg += s.reps * s.weightKg;
        stimulatingSets += setQualityMultiplier(s, baseE1rm, isBw);
      }

      const em = musclesForExercise(tr.exerciseId, ex?.group);
      // Pelland et al. (2025) fractional credit: high = 1.0, medium = 0.5, low = 0.33
      const groupCredit = new Map<MuscleGroupId, number>();
      const apply = (parts: MusclePartId[], w: number) => {
        for (const pid of parts) {
          const g = PART_BY_ID.get(pid)?.group;
          if (g && (groupCredit.get(g) ?? 0) < w) groupCredit.set(g, w);
        }
      };
      apply(em.high, 1.0);
      apply(em.medium, 0.5);
      apply(em.low, 0.33);

      for (const [g, w] of groupCredit.entries()) {
        effSetsByGroup.set(g, (effSetsByGroup.get(g) ?? 0) + stimulatingSets * w);
        const prev = lastDateByGroup.get(g);
        if (!prev || tr.date > prev) lastDateByGroup.set(g, tr.date);
      }
    }
  }

  let weeksSpan = days ? days / 7 : 4;
  if (!days && filtered.length > 0) {
    const earliest = filtered.reduce((min, e) => (e.date < min ? e.date : min), filtered[0].date);
    const diffDays = Math.max(7, Math.round((Date.parse(today) - Date.parse(earliest)) / 86400000) + 1);
    weeksSpan = diffDays / 7;
  }
  const goalFactor = GOAL_VOLUME_FACTOR[goal] ?? 1.0;

  let weightedScoreSum = 0;
  let weightTotal = 0;

  const muscleHeat: MuscleHeatEntry[] = MUSCLE_GROUPS.map((g) => {
    const lm = MUSCLE_VOLUME_LANDMARKS[g.id];
    const mevSets = Math.max(1, Math.round(lm.mev * goalFactor * weeksSpan * 10) / 10);
    const targetSets = Math.max(2, Math.round(lm.opt * goalFactor * weeksSpan * 10) / 10);
    const effectiveSets = Math.round((effSetsByGroup.get(g.id) ?? 0) * 10) / 10;

    // Diminishing-returns 0–100 score: 0..MEV -> 0..50, MEV..Target -> 50..100
    let score = 0;
    if (effectiveSets <= mevSets) {
      score = Math.round((effectiveSets / mevSets) * 50);
    } else {
      score = Math.min(100, Math.round(50 + ((effectiveSets - mevSets) / Math.max(1, targetSets - mevSets)) * 50));
    }

    const status: MuscleHeatStatus = score >= 80 ? 'green' : score >= 50 ? 'amber' : 'red';
    const overMRV = effectiveSets > targetSets * 1.4;

    weightedScoreSum += score * lm.weight;
    weightTotal += lm.weight;

    return {
      groupId: g.id,
      label: g.label,
      effectiveSets,
      mevSets,
      targetSets,
      score,
      repRange: lm.repRange,
      overMRV,
      status,
      lastDate: lastDateByGroup.get(g.id),
    };
  });

  const trainingScore = weightTotal > 0 ? Math.round(weightedScoreSum / weightTotal) : 0;

  return {
    period,
    goal,
    trainingScore,
    sessions: sessionKeys.size,
    activeDays: activeDates.size,
    totalSets,
    totalReps,
    totalVolumeKg: Math.round(totalVolumeKg),
    totalKcal: Math.round(totalKcal),
    totalMinutes: Math.round(totalMinutes),
    avgMinutes: sessionKeys.size > 0 ? Math.round(totalMinutes / sessionKeys.size) : 0,
    muscleHeat,
  };
}
