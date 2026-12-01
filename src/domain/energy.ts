import type { Exercise, StrengthSet } from './types';
import { INTENSITY, type Intensity } from './exercises';

/**
 * Deterministic energy expenditure model for both strength and aerobic exercise.
 *
 * 1. Strength (when sets are provided):
 *    Grounded in Byrd et al. (1996, 1998), Robergs et al. (2007), Scott (2011), and
 *    Reis et al. (PLOS ONE 2017):
 *      - Effective mass per rep:  m_eff = externalLoadKg + bwFrac * bodyWeightKg
 *      - External mechanical work: W (J) = m_eff * 9.81 * dispM * reps
 *      - Net metabolic work cost:  E_work = W / (4184 * eff)
 *        where `eff` (~0.10–0.15) folds concentric efficiency (~22%), eccentric work (~1/3),
 *        stabilization, and post-set anaerobic / PCr recovery (EPOC).
 *      - Active postural/isometric cost during work time (actual `workSec` when timed, else ~3.2 s/rep)
 *        plus resting metabolic cost (1 MET) across total session time (work + rest).
 *    When no sets are provided, falls back to MET * bodyWeightKg * hours.
 *
 * 2. Aerobic:
 *    Uses duration, user body weight, and optional distance OR velocity (speedKmh):
 *      - Walking (ACSM): VO2 = 3.5 + 0.1*v + 1.8*v*grade
 *      - Running (ACSM): VO2 = 3.5 + 0.2*v + 0.9*v*grade
 *      - Cycling, Rowing, Swimming: Compendium speed bands when velocity/distance is known.
 *      - Other aerobic: Compendium MET * intensity factor * bodyWeightKg * hours.
 *
 * "Net" is the energy above resting (1 MET = 1 kcal/kg/h): what extra unplanned activity
 * adds on top of resting expenditure.
 */

export interface EnergyEstimate {
  kcal: number;
  netKcal: number;
  low: number;
  high: number;
  met: number;
  method: string;
  /** km/h, when computed from distance or supplied directly */
  speedKmh?: number;
}

const WALK = new Set(['ex:walk', 'ex:walk-brisk', 'ex:walk-incline', 'ex:hike']);
const RUN = new Set(['ex:run-easy', 'ex:run', 'ex:run-tempo', 'ex:sprints', 'ex:interval-run']);
const CYCLE = new Set(['ex:cycle', 'ex:cycle-stationary', 'ex:spin']);
const SWIM = new Set(['ex:swim', 'ex:swim-breast']);

/** Compendium of Physical Activities — bicycling by speed (km/h upper bound → MET). */
const CYCLE_BANDS: [number, number][] = [
  [16, 4.0],
  [19.2, 6.8],
  [22.4, 8.0],
  [25.6, 10.0],
  [30.6, 12.0],
  [Infinity, 15.8],
];

/** Compendium speed bands for swimming (km/h upper bound → MET). */
const SWIM_BANDS: [number, number][] = [
  [1.8, 5.5],
  [2.4, 7.5],
  [3.0, 9.5],
  [Infinity, 11.0],
];

/** Compendium / Concept2 speed bands for rowing ergometer (km/h upper bound → MET). */
const ROW_BANDS: [number, number][] = [
  [10.0, 5.5],
  [12.5, 7.5],
  [14.5, 10.0],
  [Infinity, 12.5],
];

export interface StrengthBiomechanics {
  /** Average vertical displacement per rep (meters). */
  dispM: number;
  /** Fraction of user body mass displaced against gravity (0..1). */
  bwFrac: number;
  /** Effective net metabolic efficiency (mechanical J / metabolic J, incl. eccentric & anaerobic EPOC). */
  eff: number;
  /** Active muscular/postural MET during set execution (used for isometric or low-load sets). */
  activeMet: number;
  /** True when reps represent seconds (e.g. plank, Copenhagen) or metres (sled/carry). */
  isometric?: boolean;
}

const BIO_DEFAULTS: Record<string, StrengthBiomechanics> = {
  // Lower-body heavy compounds
  squat: { dispM: 0.58, bwFrac: 0.72, eff: 0.11, activeMet: 6.5 },
  hinge: { dispM: 0.50, bwFrac: 0.35, eff: 0.11, activeMet: 6.0 },
  lunge: { dispM: 0.48, bwFrac: 0.78, eff: 0.11, activeMet: 6.0 },
  legMachine: { dispM: 0.42, bwFrac: 0.10, eff: 0.12, activeMet: 4.5 },
  hipThrust: { dispM: 0.32, bwFrac: 0.35, eff: 0.12, activeMet: 5.0 },
  calf: { dispM: 0.12, bwFrac: 0.85, eff: 0.14, activeMet: 3.5 },
  // Upper-body compounds
  press: { dispM: 0.42, bwFrac: 0.08, eff: 0.12, activeMet: 4.8 },
  ohp: { dispM: 0.52, bwFrac: 0.10, eff: 0.12, activeMet: 5.0 },
  pushup: { dispM: 0.35, bwFrac: 0.65, eff: 0.12, activeMet: 5.0 },
  pullup: { dispM: 0.52, bwFrac: 0.95, eff: 0.12, activeMet: 6.0 },
  dip: { dispM: 0.42, bwFrac: 0.92, eff: 0.12, activeMet: 5.8 },
  row: { dispM: 0.40, bwFrac: 0.12, eff: 0.12, activeMet: 5.0 },
  // Isolations
  armIso: { dispM: 0.36, bwFrac: 0.04, eff: 0.14, activeMet: 3.4 },
  deltIso: { dispM: 0.38, bwFrac: 0.05, eff: 0.14, activeMet: 3.6 },
  smallIso: { dispM: 0.14, bwFrac: 0.03, eff: 0.15, activeMet: 3.0 },
  core: { dispM: 0.32, bwFrac: 0.30, eff: 0.13, activeMet: 4.0 },
  isometric: { dispM: 0.0, bwFrac: 0.50, eff: 0.14, activeMet: 4.2, isometric: true },
  power: { dispM: 0.65, bwFrac: 0.80, eff: 0.10, activeMet: 8.0 },
};

const EXERCISE_BIO: Record<string, StrengthBiomechanics> = {
  'ex:squat': BIO_DEFAULTS.squat,
  'ex:front-squat': BIO_DEFAULTS.squat,
  'ex:hack-squat': { dispM: 0.52, bwFrac: 0.55, eff: 0.11, activeMet: 6.0 },
  'ex:leg-press': { dispM: 0.45, bwFrac: 0.12, eff: 0.12, activeMet: 5.2 },
  'ex:split-squat': BIO_DEFAULTS.lunge,
  'ex:lunge': BIO_DEFAULTS.lunge,
  'ex:reverse-lunge': BIO_DEFAULTS.lunge,
  'ex:deadlift': { dispM: 0.52, bwFrac: 0.40, eff: 0.105, activeMet: 6.5 },
  'ex:rdl': BIO_DEFAULTS.hinge,
  'ex:db-rdl': BIO_DEFAULTS.hinge,
  'ex:sl-rdl': { dispM: 0.46, bwFrac: 0.45, eff: 0.115, activeMet: 5.2 },
  'ex:back-ext': { dispM: 0.40, bwFrac: 0.45, eff: 0.12, activeMet: 4.5 },
  'ex:hip-thrust': BIO_DEFAULTS.hipThrust,
  'ex:leg-ext': BIO_DEFAULTS.legMachine,
  'ex:leg-curl': BIO_DEFAULTS.legMachine,
  'ex:leg-curl-seated': BIO_DEFAULTS.legMachine,
  'ex:nordic': { dispM: 0.45, bwFrac: 0.72, eff: 0.11, activeMet: 5.5 },
  'ex:hip-abduction': { dispM: 0.28, bwFrac: 0.05, eff: 0.14, activeMet: 3.5 },
  'ex:hip-adduction': { dispM: 0.28, bwFrac: 0.05, eff: 0.14, activeMet: 3.5 },
  'ex:calf': BIO_DEFAULTS.calf,
  'ex:calf-legpress': { dispM: 0.12, bwFrac: 0.10, eff: 0.14, activeMet: 3.5 },
  'ex:calf-seated': { dispM: 0.10, bwFrac: 0.08, eff: 0.14, activeMet: 3.2 },
  'ex:tibialis-raise': { dispM: 0.10, bwFrac: 0.20, eff: 0.15, activeMet: 3.0 },

  'ex:bench': BIO_DEFAULTS.press,
  'ex:db-bench': BIO_DEFAULTS.press,
  'ex:machine-press': BIO_DEFAULTS.press,
  'ex:incline-db': BIO_DEFAULTS.press,
  'ex:incline-bb': BIO_DEFAULTS.press,
  'ex:incline-machine': BIO_DEFAULTS.press,
  'ex:cgbp': BIO_DEFAULTS.press,
  'ex:db-fly': BIO_DEFAULTS.deltIso,
  'ex:pec-deck': BIO_DEFAULTS.deltIso,
  'ex:cable-cross': BIO_DEFAULTS.deltIso,
  'ex:pushup': BIO_DEFAULTS.pushup,
  'ex:dip': BIO_DEFAULTS.dip,

  'ex:pullup': BIO_DEFAULTS.pullup,
  'ex:chinup': BIO_DEFAULTS.pullup,
  'ex:lat-pulldown': BIO_DEFAULTS.row,
  'ex:neutral-pulldown': BIO_DEFAULTS.row,
  'ex:row-bb': { dispM: 0.42, bwFrac: 0.20, eff: 0.115, activeMet: 5.5 },
  'ex:row-db': BIO_DEFAULTS.row,
  'ex:cable-row': BIO_DEFAULTS.row,
  'ex:chest-row': BIO_DEFAULTS.row,
  'ex:straight-arm-pulldown': BIO_DEFAULTS.deltIso,
  'ex:shrug': BIO_DEFAULTS.smallIso,

  'ex:ohp': BIO_DEFAULTS.ohp,
  'ex:db-press': BIO_DEFAULTS.ohp,
  'ex:machine-shoulder': BIO_DEFAULTS.ohp,
  'ex:landmine-press': BIO_DEFAULTS.ohp,
  'ex:lateral': BIO_DEFAULTS.deltIso,
  'ex:cable-lateral': BIO_DEFAULTS.deltIso,
  'ex:machine-lateral': BIO_DEFAULTS.deltIso,
  'ex:rear-delt': BIO_DEFAULTS.deltIso,
  'ex:reverse-pec-deck': BIO_DEFAULTS.deltIso,
  'ex:face-pull': BIO_DEFAULTS.deltIso,
  'ex:ext-rotation': BIO_DEFAULTS.smallIso,
  'ex:ytw': BIO_DEFAULTS.smallIso,
  'ex:band-pull-apart': BIO_DEFAULTS.smallIso,
  'ex:neck': BIO_DEFAULTS.smallIso,

  'ex:curl-bb': BIO_DEFAULTS.armIso,
  'ex:incline-curl': BIO_DEFAULTS.armIso,
  'ex:preacher-curl': BIO_DEFAULTS.armIso,
  'ex:cable-curl': BIO_DEFAULTS.armIso,
  'ex:curl-hammer': BIO_DEFAULTS.armIso,
  'ex:pushdown': BIO_DEFAULTS.armIso,
  'ex:overhead-ext': BIO_DEFAULTS.armIso,
  'ex:skullcrusher': BIO_DEFAULTS.armIso,
  'ex:wrist-curl': BIO_DEFAULTS.smallIso,
  'ex:reverse-wrist-curl': BIO_DEFAULTS.smallIso,

  'ex:plank': BIO_DEFAULTS.isometric,
  'ex:copenhagen': BIO_DEFAULTS.isometric,
  'ex:farmer': { dispM: 0.0, bwFrac: 1.0, eff: 0.12, activeMet: 6.0, isometric: true },
  'ex:sled-push': { dispM: 0.0, bwFrac: 1.0, eff: 0.10, activeMet: 8.0, isometric: true },
  'ex:hlr': { dispM: 0.45, bwFrac: 0.35, eff: 0.13, activeMet: 4.5 },
  'ex:cable-crunch': BIO_DEFAULTS.core,
  'ex:ab-wheel': { dispM: 0.38, bwFrac: 0.55, eff: 0.12, activeMet: 5.0 },
  'ex:pallof': BIO_DEFAULTS.core,
  'ex:dead-bug': BIO_DEFAULTS.core,
  'ex:landmine-rot': BIO_DEFAULTS.core,
  'ex:woodchop': BIO_DEFAULTS.core,

  'ex:kb-swing': BIO_DEFAULTS.power,
  'ex:clean': BIO_DEFAULTS.power,
  'ex:burpee': BIO_DEFAULTS.power,
  'ex:box-jump': BIO_DEFAULTS.power,
  'ex:broad-jump': BIO_DEFAULTS.power,
  'ex:squat-jump': BIO_DEFAULTS.power,
  'ex:jump-squat-loaded': BIO_DEFAULTS.power,
  'ex:pogo': { dispM: 0.25, bwFrac: 0.95, eff: 0.12, activeMet: 7.0 },
  'ex:lateral-bound': BIO_DEFAULTS.power,
  'ex:mb-rot-throw': BIO_DEFAULTS.power,
  'ex:mb-slam': BIO_DEFAULTS.power,
  'ex:push-press': BIO_DEFAULTS.power,
  'ex:tgu': { dispM: 0.70, bwFrac: 0.75, eff: 0.11, activeMet: 5.5 },
};

export function strengthBiomechanics(exerciseId: string): StrengthBiomechanics {
  return EXERCISE_BIO[exerciseId] ?? BIO_DEFAULTS.press;
}

/**
 * Deterministic strength calorie estimate from sets (weight × reps), body weight,
 * per-exercise biomechanics, and execution/rest timing.
 */
export function estimateStrengthKcal(
  exercise: Pick<Exercise, 'id' | 'met' | 'kind'>,
  sets: StrengthSet[],
  bodyWeightKg: number,
  fallbackMinutes?: number,
): EnergyEstimate {
  const bio = strengthBiomechanics(exercise.id);
  const validSets = sets.filter((s) => s.reps > 0 || (s.workSec ?? 0) > 0);
  if (!validSets.length) {
    const hrs = Math.max(0, fallbackMinutes ?? 0) / 60;
    const kcal = Math.round(exercise.met * bodyWeightKg * hrs);
    return {
      kcal,
      netKcal: Math.round(Math.max(0, exercise.met - 1) * bodyWeightKg * hrs),
      low: Math.round(kcal * 0.75),
      high: Math.round(kcal * 1.25),
      met: exercise.met,
      method: `MET ${exercise.met.toFixed(1)}`,
    };
  }

  let mechanicalJ = 0;
  let totalWorkSec = 0;
  let totalRestSec = 0;
  let volumeLoadKg = 0;

  for (let i = 0; i < validSets.length; i++) {
    const s = validSets[i];
    const workSec = s.workSec && s.workSec > 0
      ? s.workSec
      : bio.isometric
        ? Math.max(10, s.reps)
        : Math.max(12, Math.round(s.reps * 3.2));
    totalWorkSec += workSec;
    if (s.restBeforeSec != null) {
      totalRestSec += s.restBeforeSec;
    } else if (i > 0) {
      totalRestSec += 90;
    }

    if (!bio.isometric) {
      const mEff = Math.max(0, s.weightKg) + bio.bwFrac * bodyWeightKg;
      mechanicalJ += mEff * 9.81 * bio.dispM * s.reps;
      volumeLoadKg += s.weightKg * s.reps;
    }
  }

  const totalSecFromSets = totalWorkSec + totalRestSec;
  const totalSec = fallbackMinutes && fallbackMinutes * 60 > totalSecFromSets
    ? fallbackMinutes * 60
    : Math.max(60, totalSecFromSets);
  const totalHours = totalSec / 3600;
  const workHours = totalWorkSec / 3600;
  const restHours = Math.max(0, totalHours - workHours);

  // 1. Net mechanical work + anaerobic/EPOC energy cost (kcal)
  const mechNetKcal = mechanicalJ / (4184 * bio.eff);

  // 2. Active muscular/postural overhead during set execution (above rest)
  //    For isometric exercises this is the primary driver; for dynamic lifts it captures
  //    stabilization & isometric bracing cost alongside mechanical work.
  const activeFactor = bio.isometric ? 1.0 : 0.35;
  const loadBonus = bio.isometric
    ? 1 + (validSets.reduce((a, s) => a + s.weightKg, 0) / validSets.length) / Math.max(40, bodyWeightKg)
    : 1;
  const activeNetKcal = Math.max(0, bio.activeMet - 1) * bodyWeightKg * workHours * activeFactor * loadBonus;

  // 3. Elevated inter-set recovery VO2 (~0.6 MET above resting during rest intervals)
  const recoveryNetKcal = 0.6 * bodyWeightKg * restHours;

  // 4. Resting baseline (1 MET) across the exercise duration
  const restingKcal = 1.0 * bodyWeightKg * totalHours;

  const netKcal = Math.max(1, Math.round(mechNetKcal + activeNetKcal + recoveryNetKcal));
  const kcal = Math.max(netKcal + 1, Math.round(restingKcal + mechNetKcal + activeNetKcal + recoveryNetKcal));
  const effectiveMet = totalHours > 0 ? kcal / (bodyWeightKg * totalHours) : exercise.met;

  const method = bio.isometric
    ? `isometric work (${Math.round(totalWorkSec)} s)`
    : volumeLoadKg > 0
      ? `mechanical work (${Math.round(volumeLoadKg)} kg vol)`
      : `bodyweight work (${validSets.reduce((a, s) => a + s.reps, 0)} reps)`;

  return {
    kcal,
    netKcal,
    low: Math.round(kcal * 0.82),
    high: Math.round(kcal * 1.18),
    met: Math.round(effectiveMet * 10) / 10,
    method,
  };
}

export function pacePerKm(minutes: number, km: number): string | undefined {
  if (!(minutes > 0 && km > 0)) return undefined;
  const secPerKm = (minutes * 60) / km;
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

export function estimateActivity(args: {
  exercise: Pick<Exercise, 'id' | 'met' | 'kind'>;
  minutes: number;
  weightKg: number;
  distanceKm?: number;
  /** Optional explicit velocity in km/h (used when distance is not given). */
  speedKmh?: number;
  /** Optional logged strength sets (enables deterministic weight × reps × time calculation). */
  sets?: StrengthSet[];
  intensity?: Intensity;
  inclinePct?: number;
}): EnergyEstimate {
  const { exercise, minutes, weightKg } = args;

  // Strength with sets -> deterministic mechanical-work + timing equation
  if (exercise.kind === 'strength' && args.sets?.length) {
    return estimateStrengthKcal(exercise, args.sets, weightKg, minutes > 0 ? minutes : undefined);
  }

  const hours = Math.max(0, minutes) / 60;
  const grade = (args.inclinePct ?? (exercise.id === 'ex:walk-incline' ? 8 : 0)) / 100;
  const km = args.distanceKm ?? 0;
  let met: number;
  let method: string;
  let spread = 0.3; // MET tables: ±30 %
  let speedKmh: number | undefined;

  if (args.speedKmh && args.speedKmh > 0) {
    speedKmh = args.speedKmh;
  } else if (minutes > 0 && km > 0) {
    speedKmh = (km / minutes) * 60;
  }
  const v = speedKmh ? (speedKmh * 1000) / 60 : 0; // m/min

  if (v > 0 && (WALK.has(exercise.id) || RUN.has(exercise.id))) {
    // walking equation up to ~8 km/h unless it's a run; running equation above that
    const running = RUN.has(exercise.id) ? v >= 100 : v > 134;
    const vo2 = running ? 3.5 + 0.2 * v + 0.9 * v * grade : 3.5 + 0.1 * v + 1.8 * v * grade;
    met = vo2 / 3.5;
    method = `${running ? 'running' : 'walking'} equation at ${speedKmh!.toFixed(1)} km/h`;
    spread = 0.2;
  } else if (v > 0 && CYCLE.has(exercise.id)) {
    met = CYCLE_BANDS.find(([max]) => speedKmh! < max)![1];
    method = `cycling at ${speedKmh!.toFixed(1)} km/h`;
    spread = 0.22;
  } else if (v > 0 && SWIM.has(exercise.id)) {
    met = SWIM_BANDS.find(([max]) => speedKmh! < max)![1];
    method = `swimming at ${speedKmh!.toFixed(1)} km/h`;
    spread = 0.22;
  } else if (v > 0 && exercise.id === 'ex:row') {
    met = ROW_BANDS.find(([max]) => speedKmh! < max)![1];
    method = `rowing at ${speedKmh!.toFixed(1)} km/h`;
    spread = 0.22;
  } else {
    const factor = exercise.kind === 'aerobic' ? INTENSITY[args.intensity ?? 'moderate'].factor : 1;
    met = exercise.met * factor;
    method = `MET ${met.toFixed(1)}${exercise.kind === 'aerobic' ? ` (${INTENSITY[args.intensity ?? 'moderate'].label.toLowerCase()})` : ''}`;
  }

  const kcal = Math.round(met * weightKg * hours);
  return {
    kcal,
    netKcal: Math.round(Math.max(0, met - 1) * weightKg * hours),
    low: Math.round(kcal * (1 - spread)),
    high: Math.round(kcal * (1 + spread)),
    met,
    method,
    speedKmh,
  };
}

/**
 * Recalculate calories for historical strength training entries that have logged sets,
 * returning only the entries whose kcal or netKcal changed.
 */
export function recalculateTrainingKcal<T extends {
  id: string;
  exerciseId: string;
  kind: Exercise['kind'];
  durationMin: number;
  sets?: StrengthSet[];
  kcal: number;
  netKcal?: number;
}>(
  entries: T[],
  exercises: Pick<Exercise, 'id' | 'met' | 'kind'>[],
  bodyWeightKg: number,
): T[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const changed: T[] = [];
  for (const tr of entries) {
    if (tr.kind !== 'strength' || !tr.sets?.length) continue;
    const ex = byId.get(tr.exerciseId) ?? { id: tr.exerciseId, met: 5, kind: 'strength' as const };
    const est = estimateStrengthKcal(ex, tr.sets, bodyWeightKg, tr.durationMin > 0 ? tr.durationMin : undefined);
    if (tr.kcal !== est.kcal || tr.netKcal !== est.netKcal) {
      changed.push({ ...tr, kcal: est.kcal, netKcal: est.netKcal });
    }
  }
  return changed;
}

