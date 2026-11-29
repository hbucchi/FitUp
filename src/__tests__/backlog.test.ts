import { describe, expect, test } from 'vitest';
import { cyclePhase, dailyWaterTargetMl, navyBodyFatPct, rollingWeightAverage } from '../domain/metrics';
import { averageNutrients, personalizedTarget } from '../domain/nutrients';
import { energyAvailability } from '../domain/nutritionPlan';
import { affectedMuscleGroups, doubleProgressionHint, weeklyMuscleSets, workloadACWR } from '../domain/weekly';
import { trainingPoints } from '../domain/xp';
import { barbellPlates } from '../ui/screens/Session';
import { executeTool, type AgentContext } from '../agent/tools';
import { buildIndex } from '../data/search';
import { useStore } from '../data/store';
import type { TrainingEntry } from '../domain/types';

describe('nutritionist backlog domain', () => {
  test('dailyWaterTargetMl scales with body weight and training duration', () => {
    expect(dailyWaterTargetMl(70, 0)).toBe(2450);
    expect(dailyWaterTargetMl(70, 60)).toBe(3050);
    expect(dailyWaterTargetMl(40, 0)).toBe(1500); // floor
  });

  test('navyBodyFatPct estimates body fat for men and women', () => {
    const m = navyBodyFatPct('male', 180, 84, 39);
    expect(m).toBeGreaterThan(12);
    expect(m).toBeLessThan(18);
    const f = navyBodyFatPct('female', 165, 72, 33, 98);
    expect(f).toBeGreaterThan(20);
    expect(f).toBeLessThan(30);
    expect(navyBodyFatPct('male', 180, 35, 39)).toBeUndefined();
  });

  test('rollingWeightAverage smooths daily weigh-ins', () => {
    const pts = rollingWeightAverage([
      { date: '2026-11-01', weightKg: 80 },
      { date: '2026-11-02', weightKg: 81 },
      { date: '2026-11-03', weightKg: 79 },
    ]);
    expect(pts[2].avgKg).toBe(80);
  });

  test('cyclePhase tracks follicular and luteal phases', () => {
    expect(cyclePhase(['2026-11-01'], '2026-11-03')?.phase).toBe('menstrual');
    expect(cyclePhase(['2026-11-01'], '2026-11-10')?.phase).toBe('follicular');
    expect(cyclePhase(['2026-11-01'], '2026-11-22')?.phase).toBe('luteal');
  });

  test('personalizedTarget adjusts iron & magnesium by sex/age and averageNutrients averages days', () => {
    expect(personalizedTarget('iron', { sex: 'female', birthYear: 1995 }, new Date('2026-01-01'))).toBe(18);
    expect(personalizedTarget('iron', { sex: 'male', birthYear: 1995 }, new Date('2026-01-01'))).toBe(8);
    const avg = averageNutrients([{ kcal: 2000, iron: 10 }, { kcal: 2400, iron: 14 }]);
    expect(avg.kcal).toBe(2200);
    expect(avg.iron).toBe(12);
  });

  test('energyAvailability flags < 30 kcal/kg FFM', () => {
    expect(energyAvailability(2200, 500, 60)).toBeCloseTo(28.3, 1);
    expect(energyAvailability(2600, 400, 60)).toBeCloseTo(36.7, 1);
  });

  test('log_water agent tool records fluid intake and electrolytes', () => {
    useStore.getState().resetAll();
    const c: AgentContext = { date: '2026-11-29', index: buildIndex([]), byId: new Map(), exercises: [], weightKg: 75, logged: [], created: new Map() };
    const r = executeTool('log_water', { ml: 500, electrolytes: true }, c) as any;
    expect(r).toMatchObject({ logged: true, ml: 500, electrolytes: true });
    expect(useStore.getState().waterLogs[0]).toMatchObject({ date: '2026-11-29', ml: 500, electrolytes: true });
  });
});

describe('sports trainer backlog domain', () => {
  test('doubleProgressionHint suggests adding weight when top of rep range is hit', () => {
    const up = doubleProgressionHint([{ reps: 10, weightKg: 80, rir: 2 }, { reps: 10, weightKg: 80, rir: 2 }], 8, 10, 2);
    expect(up?.action).toBe('add-weight');
    expect(up?.weightKg).toBe(82.5);
    const rep = doubleProgressionHint([{ reps: 8, weightKg: 80 }, { reps: 9, weightKg: 80 }], 8, 10, 2);
    expect(rep?.action).toBe('add-reps');
  });

  test('barbellPlates computes plates per side for 20 kg bar', () => {
    expect(barbellPlates(100)).toEqual([25, 15]);
    expect(barbellPlates(60)).toEqual([20]);
    expect(barbellPlates(20)).toEqual([]);
  });

  test('workloadACWR flags spikes > 1.5 and weeklyMuscleSets counts hard sets', () => {
    const entries: TrainingEntry[] = [
      { id: '1', date: '2026-11-05', exerciseId: 'ex:squat', exerciseName: 'Squat', kind: 'strength', durationMin: 30, sets: [{ reps: 8, weightKg: 100 }], kcal: 200, sRpe: 5 },
      { id: '2', date: '2026-11-27', exerciseId: 'ex:squat', exerciseName: 'Squat', kind: 'strength', durationMin: 60, sets: [{ reps: 8, weightKg: 100 }, { reps: 8, weightKg: 100 }, { reps: 8, weightKg: 100 }], kcal: 400, sRpe: 9 },
      { id: '3', date: '2026-11-28', exerciseId: 'ex:squat', exerciseName: 'Squat', kind: 'strength', durationMin: 60, sets: [{ reps: 8, weightKg: 100 }], kcal: 400, sRpe: 9 },
    ];
    const acwr = workloadACWR(entries, '2026-11-29');
    expect(acwr.status).toBe('high');
    expect(acwr.ratio!).toBeGreaterThan(1.5);
    const sets = weeklyMuscleSets(entries, [{ id: 'ex:squat', group: 'Quads', kind: 'strength' }], '2026-11-29');
    expect(sets).toEqual([{ group: 'Quads', sets: 4 }]);
  });

  test('affectedMuscleGroups maps pain body parts in English and Portuguese', () => {
    expect(affectedMuscleGroups('left shoulder')).toContain('Shoulders');
    expect(affectedMuscleGroups('joelho direito')).toContain('Quads');
  });

  test('trainingPoints freezes inactivity drain when paused', () => {
    const entries: TrainingEntry[] = [
      { id: '1', date: '2026-10-01', exerciseId: 'ex:run', exerciseName: 'Run', kind: 'aerobic', durationMin: 120, kcal: 1000 },
    ];
    const unpaused = trainingPoints(entries, [], [], 75, '2026-11-29', false);
    const paused = trainingPoints(entries, [], [], 75, '2026-11-29', true);
    expect(unpaused.lost).toBeGreaterThan(0);
    expect(paused.lost).toBe(0);
    expect(paused.total).toBe(paused.earned);
  });
});
