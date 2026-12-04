import { describe, expect, test } from 'vitest';
import { SEED_EXERCISES } from '../domain/exercises';
import { DEFAULT_DAYS, generatePlan, PROGRAMS } from '../domain/programs';
import {
  coverageForExercises,
  EXERCISE_MUSCLE_MATRIX,
  MUSCLE_GROUPS,
  rankExercisesForGroups,
  suggestCompleteWorkout,
  suggestReplacements,
  WORKOUT_PRESETS,
} from '../domain/muscles';

describe('muscle x exercise matrix (3-tier intensity + benefit ranking)', () => {
  test('every strength exercise in SEED_EXERCISES is mapped in EXERCISE_MUSCLE_MATRIX', () => {
    const missing = SEED_EXERCISES
      .filter((e) => e.kind === 'strength')
      .filter((e) => !(e.id in EXERCISE_MUSCLE_MATRIX))
      .map((e) => e.id);
    expect(missing).toEqual([]);
  });

  test('every muscle group can reach 100% high-intensity coverage using SEED_EXERCISES', () => {
    const allStrengthIds = SEED_EXERCISES.filter((e) => e.kind === 'strength').map((e) => e.id);
    for (const g of MUSCLE_GROUPS) {
      const cov = coverageForExercises(allStrengthIds, [g.id]);
      expect(
        cov.allHigh,
        `${g.id} missing high-intensity parts: ${cov.parts.filter((p) => p.level !== 'high').map((p) => p.part.id).join(', ')}`,
      ).toBe(true);
    }
  });

  test('after selecting Hammer curl (rosca martelo), complementary biceps curls rank above low-benefit ones and ties sort alphabetically', () => {
    // Hammer curl: brachialis = high, biceps_long = medium, biceps_short = low
    const cov1 = coverageForExercises(['ex:curl-hammer'], ['biceps']);
    expect(cov1.parts.find((p) => p.part.id === 'brachialis')?.level).toBe('high');
    expect(cov1.parts.find((p) => p.part.id === 'biceps_long')?.level).toBe('medium');
    expect(cov1.parts.find((p) => p.part.id === 'biceps_short')?.level).toBe('low');

    // Rank remaining biceps exercises
    const ranked = rankExercisesForGroups(SEED_EXERCISES, ['biceps'], ['ex:curl-hammer']);
    const unselected = ranked.filter((r) => r.exercise.id !== 'ex:curl-hammer');

    // Barbell curl & Cable curl both upgrade biceps_short (low->high) AND biceps_long (medium->high),
    // tying for highest benefitScore — and must be sorted alphabetically ('Barbell curl' before 'Cable curl').
    expect(unselected[0].exercise.id).toBe('ex:curl-bb');
    expect(unselected[1].exercise.id).toBe('ex:cable-curl');
    expect(unselected[0].benefitScore).toBe(unselected[1].benefitScore);
    expect(unselected[0].benefitScore).toBeGreaterThan(unselected[2].benefitScore);

    // Adding Barbell curl after Hammer curl achieves 100% high intensity across all 3 biceps parts
    const cov2 = coverageForExercises(['ex:curl-hammer', 'ex:curl-bb'], ['biceps']);
    expect(cov2.allHigh).toBe(true);
    expect(cov2.complete).toBe(true);
  });

  test('hypertrophy programs cover all parts of major muscle groups each week', () => {
    for (const id of ['upper-lower', 'ppl', 'lean-out']) {
      const p = PROGRAMS.find((x) => x.id === id)!;
      const { sessions } = generatePlan(p, {
        weeks: 4,
        startDate: '2026-11-23',
        trainingDays: DEFAULT_DAYS[p.daysPerWeek],
        id: 'test-plan',
      });
      const week1Ids = sessions.filter((s) => s.week === 1).flatMap((s) => s.exercises.map((e) => e.exerciseId));

      // Biceps: all 3 parts hit (brachialis high + long high + short medium/high)
      const bicepsCov = coverageForExercises(week1Ids, ['biceps']);
      expect(bicepsCov.complete, `${id} biceps week 1`).toBe(true);
      expect(bicepsCov.parts.find((x) => x.part.id === 'brachialis')?.level).toBe('high');
      expect(bicepsCov.parts.find((x) => x.part.id === 'biceps_long')?.level).toBe('high');

      // Triceps: all 3 heads hit at high intensity
      const tricepsCov = coverageForExercises(week1Ids, ['triceps']);
      expect(tricepsCov.allHigh, `${id} triceps week 1`).toBe(true);

      // Chest, Back, Shoulders, Quads, Hamstrings, Glutes, Core: 100% covered every week
      for (const grp of ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'core'] as const) {
        const cov = coverageForExercises(week1Ids, [grp]);
        expect(cov.complete, `${id} ${grp} missing: ${cov.missing.map((x) => x.id).join(', ')}`).toBe(true);
      }

      // Calves: both gastrocnemius & soleus hit at high intensity every week
      const calfCov = coverageForExercises(week1Ids, ['calves']);
      expect(calfCov.parts.find((x) => x.part.id === 'gastrocnemius')?.level).toBe('high');
      expect(calfCov.parts.find((x) => x.part.id === 'soleus')?.level).toBe('high');
    }
  });

  test('rankExercisesForGroups excludes exercises using avoided equipment', () => {
    const withoutMachines = rankExercisesForGroups(SEED_EXERCISES, ['quads'], [], undefined, ['Machine']);
    expect(withoutMachines.length).toBeGreaterThan(0);
    expect(withoutMachines.every((r) => r.exercise.equipment !== 'Machine')).toBe(true);
  });

  test('suggestReplacements proposes muscle-matched free-weight alternatives when Machine is avoided', () => {
    const alts = suggestReplacements('ex:leg-press', SEED_EXERCISES, ['Machine']);
    expect(alts.length).toBeGreaterThan(0);
    expect(alts.every((a) => a.exercise.equipment !== 'Machine')).toBe(true);
    expect(alts.every((a) => a.exercise.id !== 'ex:leg-press')).toBe(true);
    // Top replacements for Leg press should be high-similarity quad/glute exercises
    expect(alts[0].matchPct).toBeGreaterThanOrEqual(70);
  });

  test('suggestCompleteWorkout for Legs covers all leg muscles at high intensity and prioritizes underworked groups', () => {
    const legs = WORKOUT_PRESETS.find((p) => p.id === 'legs')!;
    const plan = suggestCompleteWorkout(SEED_EXERCISES, legs.groups, [], undefined, ['hamstrings', 'calves'], 8);
    expect(plan.length).toBeGreaterThanOrEqual(4);
    expect(plan.length).toBeLessThanOrEqual(8);

    const cov = coverageForExercises(plan.map((p) => p.exerciseId), legs.groups);
    expect(cov.allHigh).toBe(true);
    // Priority muscles (hamstrings/calves) get 4 sets
    expect(plan.some((p) => p.hitsPriority && p.sets === 4)).toBe(true);

    // Respects excludedEquipment
    const noMachines = suggestCompleteWorkout(SEED_EXERCISES, legs.groups, ['Machine'], undefined, [], 8);
    const byId = new Map(SEED_EXERCISES.map((e) => [e.id, e]));
    expect(noMachines.every((p) => byId.get(p.exerciseId)?.equipment !== 'Machine')).toBe(true);
  });
});
