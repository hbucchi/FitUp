import { describe, expect, test } from 'vitest';
import {
  bodyCompositionSeries,
  dailyNutritionSeries,
  habitConsistencySeries,
  strengthProgressionByExercise,
  trainingPeriodStats,
  trialSeries,
  weeklyTrainingSeries,
  wellbeingSeries,
} from '../domain/analytics';
import { SEED_EXERCISES } from '../domain/exercises';
import type { BodyLog, CheckIn, FoodEntry, Habit, HabitLog, TrainingEntry, TrialResult, WaterLog } from '../domain/types';

describe('analytics time-series', () => {
  test('dailyNutritionSeries aggregates calories, macros, and water over rolling days', () => {
    const food: FoodEntry[] = [
      { id: '1', date: '2026-11-28', meal: 'lunch', foodId: 'f1', foodName: 'Chicken', quantity: 200, unit: 'g', grams: 200, nutrients: { kcal: 330, protein: 62, carbs: 0, fat: 7 } },
      { id: '2', date: '2026-11-28', meal: 'dinner', foodId: 'f2', foodName: 'Rice', quantity: 200, unit: 'g', grams: 200, nutrients: { kcal: 260, protein: 5, carbs: 56, fat: 1 } },
      { id: '3', date: '2026-11-29', meal: 'breakfast', foodId: 'f3', foodName: 'Oats', quantity: 100, unit: 'g', grams: 100, nutrients: { kcal: 380, protein: 13, carbs: 66, fat: 7 } },
    ];
    const water: WaterLog[] = [
      { date: '2026-11-28', ml: 2250 },
      { date: '2026-11-29', ml: 1500 },
    ];
    const s = dailyNutritionSeries(food, water, '2026-11-29', 4);
    expect(s).toHaveLength(4);
    expect(s[0]).toMatchObject({ date: '2026-11-26', kcal: 0, waterMl: 0, logged: false });
    expect(s[2]).toMatchObject({ date: '2026-11-28', kcal: 590, protein: 67, carbs: 56, fat: 8, waterMl: 2250, logged: true });
    expect(s[3]).toMatchObject({ date: '2026-11-29', kcal: 380, waterMl: 1500, logged: true });
  });

  test('bodyCompositionSeries sorts weigh-ins and computes rolling weight & lean mass', () => {
    const logs: BodyLog[] = [
      { date: '2026-11-25', weightKg: 80, bodyFatPct: 20 },
      { date: '2026-11-20', weightKg: 82, bodyFatPct: 21 },
      { date: '2026-11-29', weightKg: 79 },
    ];
    const s = bodyCompositionSeries(logs, 19);
    expect(s.map((x) => x.date)).toEqual(['2026-11-20', '2026-11-25', '2026-11-29']);
    expect(s[1].leanMassKg).toBe(64);
    expect(s[1].fatMassKg).toBe(16);
    expect(s[2].bodyFatPct).toBeUndefined();
    expect(s[2].leanMassKg).toBeCloseTo(64.0, 1);
  });

  test('strengthProgressionByExercise computes Epley e1RM progression and delta', () => {
    const entries: TrainingEntry[] = [
      {
        id: 't1', date: '2026-11-01', exerciseId: 'ex:bench', exerciseName: 'Bench press', kind: 'strength', durationMin: 20, kcal: 120,
        sets: [{ reps: 8, weightKg: 80 }, { reps: 6, weightKg: 80 }],
      },
      {
        id: 't2', date: '2026-11-15', exerciseId: 'ex:bench', exerciseName: 'Bench press', kind: 'strength', durationMin: 22, kcal: 130,
        sets: [{ reps: 10, weightKg: 85 }],
      },
      {
        id: 't3', date: '2026-11-20', exerciseId: 'ex:run', exerciseName: 'Run', kind: 'cardio', durationMin: 30, kcal: 300,
      },
    ];
    const prog = strengthProgressionByExercise(entries);
    expect(prog).toHaveLength(1);
    expect(prog[0].exerciseId).toBe('ex:bench');
    expect(prog[0].points).toHaveLength(2);
    expect(prog[0].points[0].e1rm).toBeCloseTo(101.3, 1);
    expect(prog[0].points[1].e1rm).toBeCloseTo(113.3, 1);
    expect(prog[0].deltaKg).toBeCloseTo(12.0, 1);
    expect(prog[0].deltaPct).toBeGreaterThan(10);
  });

  test('weeklyTrainingSeries buckets last 8 weeks of minutes, sets, kcal, and sessions', () => {
    const entries: TrainingEntry[] = [
      { id: '1', date: '2026-11-29', exerciseId: 'ex:squat', exerciseName: 'Squat', kind: 'strength', durationMin: 40, kcal: 240, planSessionId: 'ps1', sets: [{ reps: 8, weightKg: 100 }, { reps: 8, weightKg: 100 }] },
      { id: '2', date: '2026-11-29', exerciseId: 'ex:row', exerciseName: 'Row', kind: 'strength', durationMin: 20, kcal: 110, planSessionId: 'ps1', sets: [{ reps: 10, weightKg: 70 }] },
      { id: '3', date: '2026-11-20', exerciseId: 'ex:run', exerciseName: 'Run', kind: 'cardio', durationMin: 35, kcal: 350 },
    ];
    const s = weeklyTrainingSeries(entries, '2026-11-29', 8);
    expect(s).toHaveLength(8);
    const last = s[7];
    expect(last.minutes).toBe(60);
    expect(last.hardSets).toBe(3);
    expect(last.kcal).toBe(350);
    expect(last.sessions).toBe(1); // same planSessionId counts as 1 session
    expect(s[6].minutes).toBe(35);
    expect(s[6].sessions).toBe(1);
  });

  test('trialSeries sorts results chronologically by kind', () => {
    const trials: TrialResult[] = [
      { id: 'a', date: '2026-11-20', kind: 'squat_5rm', value: 110 },
      { id: 'b', date: '2026-11-01', kind: 'squat_5rm', value: 100 },
      { id: 'c', date: '2026-11-10', kind: 'plank_sec', value: 90 },
    ];
    expect(trialSeries(trials, 'squat_5rm')).toEqual([
      { date: '2026-11-01', value: 100 },
      { date: '2026-11-20', value: 110 },
    ]);
  });

  test('habitConsistencySeries & wellbeingSeries build daily arrays', () => {
    const habits: Habit[] = [
      { id: 'h1', name: 'Water', createdAt: '2026-11-01' },
      { id: 'h2', name: 'Stretch', createdAt: '2026-11-01' },
    ];
    const logs: HabitLog[] = [
      { date: '2026-11-28', done: ['h1'] },
      { date: '2026-11-29', done: ['h1', 'h2'] },
    ];
    const hc = habitConsistencySeries(habits, logs, '2026-11-29', 3);
    expect(hc.map((d) => d.pct)).toEqual([0, 50, 100]);

    const checkIns: CheckIn[] = [
      { date: '2026-11-29', sleepHours: 7.5, mood: 4, energy: 5, stress: 2, soreness: 3 },
    ];
    const wb = wellbeingSeries(checkIns, '2026-11-29', 2);
    expect(wb[0]).toEqual({ date: '2026-11-28', sleep: undefined, mood: undefined, energy: undefined, stress: undefined, soreness: undefined });
    expect(wb[1]).toEqual({ date: '2026-11-29', sleep: 7.5, mood: 4, energy: 5, stress: 2, soreness: 3 });
  });

  test('trainingPeriodStats aggregates period totals and Red/Amber/Green muscle heat map', () => {
    const entries: TrainingEntry[] = [
      // 10 sets of bench press within last 7 days -> chest green, triceps amber/green
      {
        id: 'e1',
        date: '2026-11-28',
        exerciseId: 'ex:bench',
        exerciseName: 'Barbell bench press',
        kind: 'strength',
        durationMin: 35,
        kcal: 220,
        sets: Array.from({ length: 10 }, () => ({ reps: 10, weightKg: 80 })),
      },
      // 4 sets of barbell curl within last 7 days -> biceps amber
      {
        id: 'e2',
        date: '2026-11-29',
        exerciseId: 'ex:curl-bb',
        exerciseName: 'Barbell curl',
        kind: 'strength',
        durationMin: 15,
        kcal: 85,
        sets: Array.from({ length: 4 }, () => ({ reps: 10, weightKg: 30 })),
      },
      // Older entry (20 days ago) excluded from 7d, included in 30d
      {
        id: 'e3',
        date: '2026-11-10',
        exerciseId: 'ex:squat',
        exerciseName: 'Barbell back squat',
        kind: 'strength',
        durationMin: 40,
        kcal: 300,
        sets: Array.from({ length: 5 }, () => ({ reps: 8, weightKg: 100 })),
      },
    ];

    const stats7 = trainingPeriodStats(entries, SEED_EXERCISES, '2026-11-29', '7d');
    expect(stats7.totalVolumeKg).toBe(10 * 10 * 80 + 4 * 10 * 30);
    expect(stats7.totalKcal).toBe(305);
    expect(stats7.totalSets).toBe(14);
    expect(stats7.sessions).toBe(2);
    expect(stats7.muscleHeat.find((m) => m.groupId === 'chest')?.status).toBe('green');
    expect(stats7.muscleHeat.find((m) => m.groupId === 'biceps')?.status).toBe('amber');
    expect(stats7.muscleHeat.find((m) => m.groupId === 'calves')?.status).toBe('red');

    const stats30 = trainingPeriodStats(entries, SEED_EXERCISES, '2026-11-29', '30d');
    expect(stats30.totalKcal).toBe(605);
    expect(stats30.totalSets).toBe(19);
    expect(stats30.sessions).toBe(3);
  });
});
