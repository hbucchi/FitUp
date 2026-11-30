import { describe, expect, test } from 'vitest';
import { estimateActivity, estimateStrengthKcal } from '../domain/energy';
import { SEED_EXERCISES } from '../domain/exercises';

const ex = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!;

describe('deterministic calorie estimation (strength & aerobic)', () => {
  test('heavier weight and more reps burn proportionally more calories in strength training', () => {
    const light = estimateStrengthKcal(ex('ex:bench'), [
      { reps: 8, weightKg: 40, workSec: 25 },
      { reps: 8, weightKg: 40, workSec: 25, restBeforeSec: 90 },
    ], 75);
    const heavy = estimateStrengthKcal(ex('ex:bench'), [
      { reps: 10, weightKg: 90, workSec: 32 },
      { reps: 10, weightKg: 90, workSec: 32, restBeforeSec: 90 },
      { reps: 10, weightKg: 90, workSec: 32, restBeforeSec: 90 },
    ], 75);
    expect(heavy.kcal).toBeGreaterThan(light.kcal * 1.8);
    expect(heavy.netKcal).toBeGreaterThan(light.netKcal * 2);
  });

  test('lower-body compound (squat) burns substantially more kcal than upper-body isolation (biceps curl)', () => {
    const squat = estimateActivity({
      exercise: ex('ex:squat'),
      minutes: 8,
      weightKg: 75,
      sets: [
        { reps: 10, weightKg: 80, workSec: 35, fullyRested: true, restBeforeSec: 0 },
        { reps: 10, weightKg: 80, workSec: 35, restBeforeSec: 120 },
        { reps: 10, weightKg: 80, workSec: 35, restBeforeSec: 120 },
      ],
    });
    const curl = estimateActivity({
      exercise: ex('ex:curl-bb'),
      minutes: 6,
      weightKg: 75,
      sets: [
        { reps: 12, weightKg: 15, workSec: 30, fullyRested: true, restBeforeSec: 0 },
        { reps: 12, weightKg: 15, workSec: 30, restBeforeSec: 90 },
        { reps: 12, weightKg: 15, workSec: 30, restBeforeSec: 90 },
      ],
    });
    expect(squat.kcal).toBeGreaterThan(curl.kcal * 2.5);
    expect(squat.kcal).toBeGreaterThanOrEqual(55);
    expect(curl.kcal).toBeGreaterThanOrEqual(12);
    expect(curl.kcal).toBeLessThanOrEqual(35);
  });

  test('aerobic exercises support explicit velocity (speedKmh) as well as distance', () => {
    const byDistance = estimateActivity({ exercise: ex('ex:run'), minutes: 30, distanceKm: 5, weightKg: 75 });
    const bySpeed = estimateActivity({ exercise: ex('ex:run'), minutes: 30, speedKmh: 10, weightKg: 75 });
    expect(bySpeed.kcal).toBe(byDistance.kcal);
    expect(bySpeed.speedKmh).toBe(10);

    const fastSwim = estimateActivity({ exercise: ex('ex:swim'), minutes: 30, speedKmh: 2.8, weightKg: 75 });
    const slowSwim = estimateActivity({ exercise: ex('ex:swim'), minutes: 30, speedKmh: 1.5, weightKg: 75 });
    expect(fastSwim.kcal).toBeGreaterThan(slowSwim.kcal);

    const fastRow = estimateActivity({ exercise: ex('ex:row'), minutes: 20, speedKmh: 15, weightKg: 75 });
    const slowRow = estimateActivity({ exercise: ex('ex:row'), minutes: 20, speedKmh: 9, weightKg: 75 });
    expect(fastRow.kcal).toBeGreaterThan(slowRow.kcal);
  });
});
