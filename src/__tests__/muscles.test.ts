import { describe, expect, test } from 'vitest';
import { SEED_EXERCISES } from '../domain/exercises';
import { DEFAULT_DAYS, generatePlan, PROGRAMS } from '../domain/programs';
import {
  coverageForExercises,
  EXERCISE_MUSCLE_MATRIX,
  MUSCLE_GROUPS,
  rankExercisesForGroups,
} from '../domain/muscles';

describe('muscle x exercise matrix', () => {
  test('every strength exercise in SEED_EXERCISES is mapped in EXERCISE_MUSCLE_MATRIX', () => {
    const missing = SEED_EXERCISES
      .filter((e) => e.kind === 'strength')
      .filter((e) => !(e.id in EXERCISE_MUSCLE_MATRIX))
      .map((e) => e.id);
    expect(missing).toEqual([]);
  });

  test('every muscle group can reach 100% primary coverage using SEED_EXERCISES', () => {
    const allStrengthIds = SEED_EXERCISES.filter((e) => e.kind === 'strength').map((e) => e.id);
    for (const g of MUSCLE_GROUPS) {
      const cov = coverageForExercises(allStrengthIds, [g.id]);
      expect(cov.allPrimary, `${g.id} missing primary parts: ${cov.parts.filter((p) => p.status !== 'primary').map((p) => p.part.id).join(', ')}`).toBe(true);
    }
  });

  test('biceps checklist tracks long head, short head, and brachialis and ranks missing-part fillers first', () => {
    const cov0 = coverageForExercises([], ['biceps']);
    expect(cov0.totalCount).toBe(3);
    expect(cov0.coveredCount).toBe(0);

    // Selecting incline curl covers long & short head as primary, brachialis as secondary
    const cov1 = coverageForExercises(['ex:incline-curl'], ['biceps']);
    expect(cov1.primaryCount).toBe(2);
    expect(cov1.parts.find((p) => p.part.id === 'brachialis')?.status).toBe('secondary');

    // Ranking should suggest hammer curl / preacher curl (which hit brachialis as primary)
    const ranked = rankExercisesForGroups(SEED_EXERCISES, ['biceps'], ['ex:incline-curl']);
    const nextSuggested = ranked.find((r) => r.exercise.id !== 'ex:incline-curl')!;
    expect(nextSuggested.primaryHits.some((p) => p.id === 'brachialis')).toBe(true);

    // Adding hammer curl hits all 3 biceps parts as primary
    const cov2 = coverageForExercises(['ex:incline-curl', 'ex:curl-hammer'], ['biceps']);
    expect(cov2.allPrimary).toBe(true);
    expect(cov2.complete).toBe(true);
  });

  test('hypertrophy programs cover all parts of major muscle groups each week (including all biceps & triceps heads)', () => {
    for (const id of ['upper-lower', 'ppl', 'lean-out']) {
      const p = PROGRAMS.find((x) => x.id === id)!;
      const { sessions } = generatePlan(p, {
        weeks: 4,
        startDate: '2026-11-23',
        trainingDays: DEFAULT_DAYS[p.daysPerWeek],
        id: 'test-plan',
      });
      const week1Ids = sessions.filter((s) => s.week === 1).flatMap((s) => s.exercises.map((e) => e.exerciseId));

      // Biceps: all 3 parts (long head, short head, brachialis) hit as primary every week
      const bicepsCov = coverageForExercises(week1Ids, ['biceps']);
      expect(bicepsCov.allPrimary, `${id} biceps week 1`).toBe(true);

      // Triceps: all 3 heads (long, lateral, medial) hit as primary every week
      const tricepsCov = coverageForExercises(week1Ids, ['triceps']);
      expect(tricepsCov.allPrimary, `${id} triceps week 1`).toBe(true);

      // Chest, Back, Shoulders, Quads, Hamstrings, Glutes, Core: 100% covered every week
      for (const grp of ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'core'] as const) {
        const cov = coverageForExercises(week1Ids, [grp]);
        expect(cov.complete, `${id} ${grp} missing: ${cov.missing.map((x) => x.id).join(', ')}`).toBe(true);
      }

      // Calves: both gastrocnemius & soleus hit as primary every week
      const calfCov = coverageForExercises(week1Ids, ['calves']);
      expect(calfCov.parts.find((x) => x.part.id === 'gastrocnemius')?.status).toBe('primary');
      expect(calfCov.parts.find((x) => x.part.id === 'soleus')?.status).toBe('primary');
    }
  });
});
