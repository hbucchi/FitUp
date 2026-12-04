import type { Exercise } from './types';

export type MuscleGroupId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'core';

export type MusclePartId =
  // Chest
  | 'pec_upper'
  | 'pec_mid'
  | 'pec_lower'
  // Back
  | 'lat_upper'
  | 'lat_lower'
  | 'trap_upper'
  | 'trap_mid_rhomboids'
  | 'erectors'
  // Shoulders
  | 'delt_front'
  | 'delt_side'
  | 'delt_rear'
  | 'rotator_cuff'
  // Biceps
  | 'biceps_long'
  | 'biceps_short'
  | 'brachialis'
  // Triceps
  | 'triceps_long'
  | 'triceps_lateral'
  | 'triceps_medial'
  // Forearms & Grip
  | 'brachioradialis'
  | 'wrist_flexors'
  | 'wrist_extensors'
  // Quads
  | 'rectus_femoris'
  | 'vastus_lateralis'
  | 'vastus_medialis'
  | 'vastus_intermedius'
  // Hamstrings
  | 'biceps_femoris_long'
  | 'biceps_femoris_short'
  | 'semitendinosus_membranosus'
  // Glutes
  | 'glute_max_upper'
  | 'glute_max_lower'
  | 'glute_med_min'
  // Calves & Shins
  | 'gastrocnemius'
  | 'soleus'
  | 'tibialis_anterior'
  // Adductors
  | 'adductor_magnus'
  | 'adductor_inner'
  // Core
  | 'abs_upper'
  | 'abs_lower'
  | 'obliques'
  | 'deep_core';

export type ActivationLevel = 'none' | 'low' | 'medium' | 'high';

export const LEVEL_RANK: Record<ActivationLevel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export interface MusclePart {
  id: MusclePartId;
  group: MuscleGroupId;
  label: string;
}

export interface MuscleGroupDef {
  id: MuscleGroupId;
  label: string;
}

export const MUSCLE_GROUPS: MuscleGroupDef[] = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'forearms', label: 'Forearms' },
  { id: 'quads', label: 'Quads' },
  { id: 'hamstrings', label: 'Hamstrings' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'calves', label: 'Calves' },
  { id: 'adductors', label: 'Adductors' },
  { id: 'core', label: 'Core' },
];

export const MUSCLE_PARTS: MusclePart[] = [
  // Chest (3)
  { id: 'pec_upper', group: 'chest', label: 'Upper chest (clavicular)' },
  { id: 'pec_mid', group: 'chest', label: 'Mid chest (sternocostal)' },
  { id: 'pec_lower', group: 'chest', label: 'Lower chest (abdominal)' },
  // Back (5)
  { id: 'lat_upper', group: 'back', label: 'Upper lats & teres major' },
  { id: 'lat_lower', group: 'back', label: 'Lower lats (iliac/lumbar)' },
  { id: 'trap_upper', group: 'back', label: 'Upper traps' },
  { id: 'trap_mid_rhomboids', group: 'back', label: 'Mid/lower traps & rhomboids' },
  { id: 'erectors', group: 'back', label: 'Lower back (erector spinae)' },
  // Shoulders (4)
  { id: 'delt_front', group: 'shoulders', label: 'Front delt (anterior)' },
  { id: 'delt_side', group: 'shoulders', label: 'Side delt (lateral)' },
  { id: 'delt_rear', group: 'shoulders', label: 'Rear delt (posterior)' },
  { id: 'rotator_cuff', group: 'shoulders', label: 'Rotator cuff' },
  // Biceps (3)
  { id: 'biceps_long', group: 'biceps', label: 'Biceps long head' },
  { id: 'biceps_short', group: 'biceps', label: 'Biceps short head' },
  { id: 'brachialis', group: 'biceps', label: 'Brachialis' },
  // Triceps (3)
  { id: 'triceps_long', group: 'triceps', label: 'Triceps long head' },
  { id: 'triceps_lateral', group: 'triceps', label: 'Triceps lateral head' },
  { id: 'triceps_medial', group: 'triceps', label: 'Triceps medial head' },
  // Forearms & Grip (3)
  { id: 'brachioradialis', group: 'forearms', label: 'Brachioradialis' },
  { id: 'wrist_flexors', group: 'forearms', label: 'Wrist flexors & grip' },
  { id: 'wrist_extensors', group: 'forearms', label: 'Wrist extensors' },
  // Quads (4)
  { id: 'rectus_femoris', group: 'quads', label: 'Rectus femoris' },
  { id: 'vastus_lateralis', group: 'quads', label: 'Vastus lateralis (outer)' },
  { id: 'vastus_medialis', group: 'quads', label: 'Vastus medialis (VMO)' },
  { id: 'vastus_intermedius', group: 'quads', label: 'Vastus intermedius' },
  // Hamstrings (3)
  { id: 'biceps_femoris_long', group: 'hamstrings', label: 'Biceps femoris (long head)' },
  { id: 'biceps_femoris_short', group: 'hamstrings', label: 'Biceps femoris (short head)' },
  { id: 'semitendinosus_membranosus', group: 'hamstrings', label: 'Inner hamstrings (semi-T/M)' },
  // Glutes (3)
  { id: 'glute_max_upper', group: 'glutes', label: 'Upper glute max' },
  { id: 'glute_max_lower', group: 'glutes', label: 'Lower glute max' },
  { id: 'glute_med_min', group: 'glutes', label: 'Gluteus medius & minimus' },
  // Calves & Shins (3)
  { id: 'gastrocnemius', group: 'calves', label: 'Gastrocnemius' },
  { id: 'soleus', group: 'calves', label: 'Soleus' },
  { id: 'tibialis_anterior', group: 'calves', label: 'Tibialis anterior (shin)' },
  // Adductors (2)
  { id: 'adductor_magnus', group: 'adductors', label: 'Adductor magnus' },
  { id: 'adductor_inner', group: 'adductors', label: 'Inner adductors (longus/brevis/gracilis)' },
  // Core (4)
  { id: 'abs_upper', group: 'core', label: 'Upper abs' },
  { id: 'abs_lower', group: 'core', label: 'Lower abs' },
  { id: 'obliques', group: 'core', label: 'Obliques' },
  { id: 'deep_core', group: 'core', label: 'Deep core (TVA)' },
];

export const PART_BY_ID = new Map<MusclePartId, MusclePart>(MUSCLE_PARTS.map((p) => [p.id, p]));

export interface ExerciseMuscles {
  /** High-intensity prime movers / peak mechanical tension. */
  high: MusclePartId[];
  /** Medium-intensity strong synergists / secondary movers. */
  medium: MusclePartId[];
  /** Low-intensity light synergists / stabilizers. */
  low: MusclePartId[];
}

const m = (
  high: MusclePartId[],
  medium: MusclePartId[] = [],
  low: MusclePartId[] = [],
): ExerciseMuscles => ({ high, medium, low });

/**
 * 3-tier (High / Medium / Low intensity) Muscle × Exercise matrix
 * covering every strength, power, and robustness exercise in SEED_EXERCISES.
 */
export const EXERCISE_MUSCLE_MATRIX: Record<string, ExerciseMuscles> = {
  // ── Chest ────────────────────────────────────────────────
  'ex:bench': m(['pec_mid', 'pec_lower'], ['pec_upper', 'delt_front', 'triceps_lateral', 'triceps_medial'], ['triceps_long', 'rotator_cuff']),
  'ex:db-bench': m(['pec_mid', 'pec_lower'], ['pec_upper', 'delt_front', 'triceps_lateral', 'triceps_medial'], ['rotator_cuff', 'biceps_short']),
  'ex:machine-press': m(['pec_mid'], ['pec_upper', 'pec_lower', 'delt_front', 'triceps_lateral'], ['triceps_medial']),
  'ex:incline-db': m(['pec_upper'], ['pec_mid', 'delt_front', 'triceps_lateral', 'triceps_medial'], ['pec_lower', 'rotator_cuff']),
  'ex:incline-bb': m(['pec_upper'], ['pec_mid', 'delt_front', 'triceps_lateral', 'triceps_medial'], ['pec_lower']),
  'ex:incline-machine': m(['pec_upper'], ['pec_mid', 'delt_front', 'triceps_lateral'], ['triceps_medial']),
  'ex:db-fly': m(['pec_mid'], ['pec_upper', 'pec_lower'], ['delt_front', 'biceps_short']),
  'ex:pec-deck': m(['pec_mid'], ['pec_upper', 'pec_lower'], ['delt_front']),
  'ex:cable-cross': m(['pec_lower', 'pec_mid'], ['pec_upper'], ['delt_front', 'abs_upper']),
  'ex:pushup': m(['pec_mid'], ['pec_lower', 'pec_upper', 'delt_front', 'triceps_lateral', 'triceps_medial'], ['deep_core', 'abs_upper']),
  'ex:dip': m(['pec_lower', 'triceps_lateral', 'triceps_medial'], ['pec_mid', 'delt_front', 'triceps_long'], ['pec_upper']),

  // ── Back ─────────────────────────────────────────────────
  'ex:deadlift': m(['erectors', 'glute_max_lower', 'biceps_femoris_long', 'semitendinosus_membranosus', 'adductor_magnus'], ['trap_upper', 'trap_mid_rhomboids', 'wrist_flexors', 'vastus_lateralis'], ['lat_lower', 'vastus_medialis', 'deep_core']),
  'ex:pullup': m(['lat_upper', 'lat_lower'], ['trap_mid_rhomboids', 'brachialis', 'brachioradialis'], ['biceps_long', 'biceps_short', 'wrist_flexors', 'delt_rear']),
  'ex:chinup': m(['lat_lower', 'biceps_short'], ['lat_upper', 'biceps_long', 'brachialis'], ['trap_mid_rhomboids', 'wrist_flexors', 'abs_upper']),
  'ex:lat-pulldown': m(['lat_upper', 'lat_lower'], ['trap_mid_rhomboids', 'brachialis'], ['biceps_long', 'biceps_short', 'wrist_flexors']),
  'ex:neutral-pulldown': m(['lat_lower', 'lat_upper'], ['brachialis', 'brachioradialis'], ['biceps_long', 'trap_mid_rhomboids', 'wrist_flexors']),
  'ex:row-bb': m(['trap_mid_rhomboids', 'lat_upper', 'erectors'], ['lat_lower', 'trap_upper', 'delt_rear'], ['biceps_long', 'brachialis', 'wrist_flexors', 'deep_core']),
  'ex:row-db': m(['lat_lower', 'trap_mid_rhomboids'], ['lat_upper', 'delt_rear', 'brachialis'], ['biceps_long', 'wrist_flexors', 'obliques']),
  'ex:cable-row': m(['trap_mid_rhomboids', 'lat_lower'], ['lat_upper', 'delt_rear', 'erectors'], ['biceps_long', 'brachialis', 'wrist_flexors']),
  'ex:chest-row': m(['trap_mid_rhomboids', 'delt_rear'], ['lat_upper', 'trap_upper'], ['lat_lower', 'biceps_long', 'brachialis', 'wrist_flexors']),
  'ex:straight-arm-pulldown': m(['lat_lower', 'lat_upper'], ['triceps_long'], ['pec_lower', 'abs_upper']),
  'ex:shrug': m(['trap_upper'], ['trap_mid_rhomboids', 'wrist_flexors'], ['erectors']),
  'ex:back-ext': m(['erectors', 'glute_max_lower'], ['biceps_femoris_long', 'semitendinosus_membranosus'], ['glute_max_upper']),

  // ── Legs (Quads, Hamstrings, Glutes, Calves, Adductors) ──
  'ex:squat': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'glute_max_lower', 'adductor_magnus'], ['erectors', 'glute_max_upper', 'deep_core'], ['rectus_femoris', 'abs_upper']),
  'ex:front-squat': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'], ['rectus_femoris', 'glute_max_lower', 'erectors', 'deep_core'], ['adductor_magnus', 'trap_mid_rhomboids']),
  'ex:hack-squat': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'], ['glute_max_lower', 'adductor_magnus'], ['rectus_femoris']),
  'ex:leg-press': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'glute_max_lower'], ['adductor_magnus'], ['rectus_femoris']),
  'ex:split-squat': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'glute_max_lower'], ['glute_med_min', 'glute_max_upper', 'adductor_magnus'], ['rectus_femoris', 'deep_core']),
  'ex:lunge': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'glute_max_lower'], ['glute_med_min', 'adductor_magnus'], ['rectus_femoris', 'soleus']),
  'ex:reverse-lunge': m(['vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'glute_max_lower'], ['glute_med_min', 'adductor_magnus'], ['rectus_femoris']),
  'ex:leg-ext': m(['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'], [], []),
  'ex:rdl': m(['biceps_femoris_long', 'semitendinosus_membranosus', 'glute_max_lower', 'erectors'], ['adductor_magnus', 'glute_max_upper', 'wrist_flexors'], ['deep_core']),
  'ex:db-rdl': m(['biceps_femoris_long', 'semitendinosus_membranosus', 'glute_max_lower', 'erectors'], ['adductor_magnus', 'wrist_flexors'], ['deep_core']),
  'ex:sl-rdl': m(['biceps_femoris_long', 'semitendinosus_membranosus', 'glute_max_lower', 'glute_med_min'], ['erectors', 'adductor_magnus'], ['deep_core', 'soleus']),
  'ex:leg-curl': m(['biceps_femoris_short', 'biceps_femoris_long', 'semitendinosus_membranosus'], ['gastrocnemius'], []),
  'ex:leg-curl-seated': m(['biceps_femoris_short', 'biceps_femoris_long', 'semitendinosus_membranosus'], ['gastrocnemius'], []),
  'ex:nordic': m(['biceps_femoris_short', 'biceps_femoris_long', 'semitendinosus_membranosus'], ['glute_max_lower', 'gastrocnemius'], ['deep_core']),
  'ex:hip-thrust': m(['glute_max_lower', 'glute_max_upper'], ['biceps_femoris_long', 'adductor_magnus'], ['semitendinosus_membranosus', 'glute_med_min']),
  'ex:hip-abduction': m(['glute_med_min', 'glute_max_upper'], [], []),
  'ex:hip-adduction': m(['adductor_magnus', 'adductor_inner'], [], []),
  'ex:copenhagen': m(['adductor_inner', 'adductor_magnus'], ['obliques', 'deep_core'], []),
  'ex:calf': m(['gastrocnemius'], ['soleus'], []),
  'ex:calf-legpress': m(['gastrocnemius'], ['soleus'], []),
  'ex:calf-seated': m(['soleus'], ['gastrocnemius'], []),
  'ex:tibialis-raise': m(['tibialis_anterior'], [], []),

  // ── Shoulders ────────────────────────────────────────────
  'ex:ohp': m(['delt_front', 'triceps_lateral', 'triceps_medial'], ['delt_side', 'pec_upper', 'trap_upper', 'deep_core'], ['triceps_long', 'rotator_cuff']),
  'ex:db-press': m(['delt_front', 'delt_side'], ['triceps_lateral', 'triceps_medial', 'pec_upper'], ['trap_upper', 'rotator_cuff']),
  'ex:machine-shoulder': m(['delt_front', 'delt_side'], ['triceps_lateral', 'triceps_medial'], ['pec_upper']),
  'ex:landmine-press': m(['delt_front', 'pec_upper'], ['delt_side', 'triceps_lateral', 'obliques'], ['triceps_medial', 'deep_core']),
  'ex:lateral': m(['delt_side'], ['trap_upper'], ['delt_front', 'rotator_cuff']),
  'ex:cable-lateral': m(['delt_side'], ['trap_upper'], ['rotator_cuff']),
  'ex:machine-lateral': m(['delt_side'], ['trap_upper'], []),
  'ex:rear-delt': m(['delt_rear'], ['trap_mid_rhomboids'], ['rotator_cuff']),
  'ex:reverse-pec-deck': m(['delt_rear'], ['trap_mid_rhomboids'], ['rotator_cuff']),
  'ex:face-pull': m(['delt_rear', 'rotator_cuff', 'trap_mid_rhomboids'], ['trap_upper'], ['biceps_long']),
  'ex:ext-rotation': m(['rotator_cuff'], ['delt_rear'], []),
  'ex:ytw': m(['trap_mid_rhomboids', 'rotator_cuff'], ['delt_rear', 'trap_upper'], []),
  'ex:band-pull-apart': m(['delt_rear', 'trap_mid_rhomboids'], ['rotator_cuff'], []),

  // ── Arms (Biceps, Triceps, Forearms) ─────────────────────
  'ex:curl-bb': m(['biceps_short', 'biceps_long'], ['brachialis', 'wrist_flexors'], ['brachioradialis']),
  'ex:incline-curl': m(['biceps_long'], ['biceps_short'], ['brachialis', 'wrist_flexors']),
  'ex:preacher-curl': m(['biceps_short', 'brachialis'], ['biceps_long'], ['wrist_flexors']),
  'ex:cable-curl': m(['biceps_long', 'biceps_short'], ['brachialis'], ['wrist_flexors']),
  'ex:curl-hammer': m(['brachialis', 'brachioradialis'], ['biceps_long'], ['biceps_short', 'wrist_flexors', 'wrist_extensors']),
  'ex:pushdown': m(['triceps_lateral', 'triceps_medial'], ['triceps_long'], []),
  'ex:overhead-ext': m(['triceps_long', 'triceps_medial'], ['triceps_lateral'], []),
  'ex:skullcrusher': m(['triceps_long', 'triceps_lateral', 'triceps_medial'], [], []),
  'ex:cgbp': m(['triceps_lateral', 'triceps_medial'], ['pec_mid', 'triceps_long', 'delt_front'], ['pec_upper']),
  'ex:wrist-curl': m(['wrist_flexors'], [], []),
  'ex:reverse-wrist-curl': m(['wrist_extensors'], ['brachioradialis'], []),

  // ── Core ─────────────────────────────────────────────────
  'ex:plank': m(['deep_core'], ['abs_upper', 'abs_lower', 'obliques'], ['delt_front']),
  'ex:hlr': m(['abs_lower'], ['abs_upper', 'obliques', 'rectus_femoris'], ['wrist_flexors']),
  'ex:cable-crunch': m(['abs_upper'], ['abs_lower'], ['obliques']),
  'ex:ab-wheel': m(['abs_upper', 'abs_lower', 'deep_core'], ['obliques'], ['lat_lower']),
  'ex:pallof': m(['obliques', 'deep_core'], ['abs_upper'], ['abs_lower']),
  'ex:dead-bug': m(['deep_core', 'abs_lower'], ['abs_upper'], ['obliques']),
  'ex:landmine-rot': m(['obliques'], ['deep_core', 'delt_front'], ['glute_med_min']),
  'ex:woodchop': m(['obliques'], ['deep_core', 'abs_upper'], ['delt_front']),

  // ── Power, Full Body & Robustness ────────────────────────
  'ex:kb-swing': m(['glute_max_lower', 'biceps_femoris_long', 'semitendinosus_membranosus'], ['erectors', 'glute_max_upper'], ['deep_core', 'wrist_flexors']),
  'ex:clean': m(['glute_max_lower', 'vastus_lateralis', 'trap_upper'], ['vastus_medialis', 'erectors', 'gastrocnemius'], ['biceps_femoris_long', 'wrist_flexors', 'deep_core']),
  'ex:farmer': m(['wrist_flexors', 'trap_upper', 'obliques'], ['deep_core', 'erectors', 'glute_med_min'], ['brachioradialis', 'wrist_extensors']),
  'ex:burpee': m(['pec_mid', 'vastus_lateralis'], ['vastus_medialis', 'delt_front', 'glute_max_lower'], ['triceps_lateral', 'abs_upper', 'gastrocnemius']),
  'ex:box-jump': m(['vastus_lateralis', 'glute_max_lower', 'gastrocnemius'], ['vastus_medialis', 'rectus_femoris', 'soleus'], ['biceps_femoris_long']),
  'ex:broad-jump': m(['glute_max_lower', 'vastus_lateralis', 'biceps_femoris_long'], ['gastrocnemius', 'vastus_medialis'], ['soleus']),
  'ex:squat-jump': m(['vastus_lateralis', 'glute_max_lower', 'gastrocnemius'], ['vastus_medialis', 'rectus_femoris'], ['soleus']),
  'ex:jump-squat-loaded': m(['vastus_lateralis', 'glute_max_lower'], ['vastus_medialis', 'gastrocnemius', 'erectors'], ['rectus_femoris']),
  'ex:pogo': m(['gastrocnemius', 'soleus'], ['tibialis_anterior'], []),
  'ex:lateral-bound': m(['glute_med_min', 'glute_max_upper', 'vastus_lateralis'], ['gastrocnemius', 'adductor_magnus'], ['adductor_inner']),
  'ex:mb-rot-throw': m(['obliques'], ['glute_max_upper', 'deep_core'], ['delt_front', 'pec_mid']),
  'ex:mb-slam': m(['abs_upper', 'lat_lower'], ['triceps_long', 'deep_core'], ['glute_max_lower']),
  'ex:push-press': m(['delt_front', 'triceps_lateral', 'vastus_lateralis'], ['delt_side', 'glute_max_lower', 'triceps_medial'], ['trap_upper', 'deep_core']),
  'ex:sled-push': m(['vastus_lateralis', 'vastus_medialis', 'glute_max_lower'], ['gastrocnemius', 'soleus'], ['deep_core', 'delt_front']),
  'ex:tgu': m(['deep_core', 'obliques', 'rotator_cuff'], ['glute_max_lower', 'delt_front'], ['vastus_lateralis', 'triceps_medial']),
  'ex:neck': m(['trap_upper'], ['erectors'], []),
};

/** Fallback mapping for custom user exercises based on their group name. */
function fallbackForGroup(group?: string): ExerciseMuscles {
  switch (group) {
    case 'Chest': return m(['pec_mid'], ['pec_upper', 'pec_lower']);
    case 'Back': return m(['lat_upper', 'trap_mid_rhomboids'], ['lat_lower'], ['erectors']);
    case 'Shoulders': return m(['delt_front', 'delt_side'], ['delt_rear']);
    case 'Arms': return m(['biceps_long', 'biceps_short'], ['brachialis'], ['triceps_lateral']);
    case 'Legs': return m(['vastus_lateralis', 'vastus_medialis', 'glute_max_lower'], ['biceps_femoris_long']);
    case 'Core': return m(['abs_upper', 'abs_lower'], ['deep_core']);
    default: return m([], [], []);
  }
}

export function musclesForExercise(exerciseId: string, fallbackGroup?: string): ExerciseMuscles {
  return EXERCISE_MUSCLE_MATRIX[exerciseId] ?? fallbackForGroup(fallbackGroup);
}

export function activationOfPart(em: ExerciseMuscles, partId: MusclePartId): ActivationLevel {
  if (em.high.includes(partId)) return 'high';
  if (em.medium.includes(partId)) return 'medium';
  if (em.low.includes(partId)) return 'low';
  return 'none';
}

export function partsForGroups(groups: MuscleGroupId[]): MusclePart[] {
  const set = new Set(groups);
  return MUSCLE_PARTS.filter((p) => set.has(p.group));
}

export interface PartCoverage {
  part: MusclePart;
  level: ActivationLevel;
  highBy: string[];
  mediumBy: string[];
  lowBy: string[];
}

export interface GroupCoverageSummary {
  parts: PartCoverage[];
  totalCount: number;
  highCount: number;
  mediumOrHighCount: number;
  coveredCount: number;
  missing: MusclePart[];
  underworked: MusclePart[];
  complete: boolean;
  allHigh: boolean;
}

/**
 * Evaluate the highest activation intensity (high / medium / low / none) achieved
 * for every anatomical part in `targetGroups` by a list of exercise IDs.
 */
export function coverageForExercises(
  exerciseIds: string[],
  targetGroups: MuscleGroupId[],
  groupById?: Map<string, string>,
): GroupCoverageSummary {
  const targetParts = partsForGroups(targetGroups);
  const highBy = new Map<MusclePartId, string[]>();
  const mediumBy = new Map<MusclePartId, string[]>();
  const lowBy = new Map<MusclePartId, string[]>();

  const pushUnique = (map: Map<MusclePartId, string[]>, part: MusclePartId, exId: string) => {
    const list = map.get(part) ?? [];
    if (!list.includes(exId)) list.push(exId);
    map.set(part, list);
  };

  for (const exId of exerciseIds) {
    const em = musclesForExercise(exId, groupById?.get(exId));
    for (const p of em.high) pushUnique(highBy, p, exId);
    for (const p of em.medium) pushUnique(mediumBy, p, exId);
    for (const p of em.low) pushUnique(lowBy, p, exId);
  }

  const parts: PartCoverage[] = targetParts.map((part) => {
    const h = highBy.get(part.id) ?? [];
    const med = mediumBy.get(part.id) ?? [];
    const l = lowBy.get(part.id) ?? [];
    const level: ActivationLevel = h.length ? 'high' : med.length ? 'medium' : l.length ? 'low' : 'none';
    return { part, level, highBy: h, mediumBy: med, lowBy: l };
  });

  const highCount = parts.filter((x) => x.level === 'high').length;
  const mediumOrHighCount = parts.filter((x) => x.level === 'high' || x.level === 'medium').length;
  const coveredCount = parts.filter((x) => x.level !== 'none').length;
  const missing = parts.filter((x) => x.level === 'none').map((x) => x.part);
  const underworked = parts.filter((x) => x.level !== 'high').map((x) => x.part);

  return {
    parts,
    totalCount: parts.length,
    highCount,
    mediumOrHighCount,
    coveredCount,
    missing,
    underworked,
    complete: parts.length > 0 && missing.length === 0,
    allHigh: parts.length > 0 && highCount === parts.length,
  };
}

/** Marginal benefit points for upgrading a muscle part from `cur` level to `next` level. */
function upgradeBenefit(cur: ActivationLevel, next: ActivationLevel): number {
  const c = LEVEL_RANK[cur];
  const n = LEVEL_RANK[next];
  if (n <= c) return 0;
  // Filling an uncovered part is most valuable, then upgrading low -> high, then medium -> high
  if (c === 0) return n === 3 ? 10 : n === 2 ? 6 : 2;
  if (c === 1) return n === 3 ? 7 : 3;
  // c === 2 && n === 3
  return 4;
}

export interface RankedExercise {
  exercise: Exercise;
  highHits: MusclePart[];
  mediumHits: MusclePart[];
  lowHits: MusclePart[];
  /** Marginal benefit score for addressing uncovered or underworked target parts. */
  benefitScore: number;
  /** Target parts this exercise upgrades (from none/low/medium to a higher intensity). */
  improves: MusclePart[];
}

export const EQUIPMENT_FILTERS = [
  'Barbell',
  'Dumbbells',
  'Machine',
  'Cable',
  'EZ bar',
  'Kettlebell',
  'Bodyweight',
  'Band',
] as const;

/**
 * Rank all strength exercises that work `targetGroups` from most beneficial to least beneficial
 * given `selectedIds`. Exercises using `excludedEquipment` are filtered out (unless already selected).
 * Ties are broken alphabetically by display name (`nameOf`).
 */
export function rankExercisesForGroups(
  exercises: Exercise[],
  targetGroups: MuscleGroupId[],
  selectedIds: string[],
  nameOf: (e: Exercise) => string = (e) => e.name,
  excludedEquipment: string[] = [],
): RankedExercise[] {
  const targetParts = partsForGroups(targetGroups);
  const targetSet = new Set(targetParts.map((p) => p.id));
  const groupById = new Map(exercises.map((e) => [e.id, e.group]));
  const cov = coverageForExercises(selectedIds, targetGroups, groupById);
  const curLevel = new Map<MusclePartId, ActivationLevel>(cov.parts.map((x) => [x.part.id, x.level]));
  const selectedSet = new Set(selectedIds);
  const excludedSet = new Set(excludedEquipment.map((s) => s.toLowerCase()));

  const out: RankedExercise[] = [];
  for (const exercise of exercises) {
    if (exercise.kind !== 'strength') continue;
    if (!selectedSet.has(exercise.id) && exercise.equipment && excludedSet.has(exercise.equipment.toLowerCase())) {
      continue;
    }
    const em = musclesForExercise(exercise.id, exercise.group);
    const highHits = em.high.filter((id) => targetSet.has(id)).map((id) => PART_BY_ID.get(id)!);
    const mediumHits = em.medium.filter((id) => targetSet.has(id)).map((id) => PART_BY_ID.get(id)!);
    const lowHits = em.low.filter((id) => targetSet.has(id)).map((id) => PART_BY_ID.get(id)!);
    if (!highHits.length && !mediumHits.length && !lowHits.length) continue;

    let benefitScore = 0;
    const improves: MusclePart[] = [];
    for (const part of targetParts) {
      const exLvl = activationOfPart(em, part.id);
      const gain = upgradeBenefit(curLevel.get(part.id) ?? 'none', exLvl);
      if (gain > 0) {
        benefitScore += gain;
        improves.push(part);
      }
    }
    out.push({ exercise, highHits, mediumHits, lowHits, benefitScore, improves });
  }

  const rawPower = (r: RankedExercise) => r.highHits.length * 3 + r.mediumHits.length * 2 + r.lowHits.length;

  return out.sort((a, b) => {
    const aSel = selectedSet.has(a.exercise.id) ? 1 : 0;
    const bSel = selectedSet.has(b.exercise.id) ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel; // keep selected exercises pinned at top
    if (!aSel) {
      if (a.benefitScore !== b.benefitScore) return b.benefitScore - a.benefitScore;
    }
    const powerDiff = rawPower(b) - rawPower(a);
    if (powerDiff !== 0) return powerDiff;
    return nameOf(a.exercise).localeCompare(nameOf(b.exercise), undefined, { sensitivity: 'base' });
  });
}

export interface ReplacementSuggestion {
  exercise: Exercise;
  /** 0–100% anatomical muscle similarity to the replaced exercise. */
  matchPct: number;
  sharedHigh: MusclePart[];
}

/**
 * Propose the best replacement exercises for `exerciseId` using our 3-tier muscle matrix,
 * automatically respecting `excludedEquipment` (e.g., avoiding machines or dumbbells).
 */
export function suggestReplacements(
  exerciseId: string,
  exercises: Exercise[],
  excludedEquipment: string[] = [],
  nameOf: (e: Exercise) => string = (e) => e.name,
  limit = 6,
): ReplacementSuggestion[] {
  const srcEx = exercises.find((e) => e.id === exerciseId);
  const src = musclesForExercise(exerciseId, srcEx?.group);
  const srcWeights = new Map<MusclePartId, number>();
  for (const p of src.high) srcWeights.set(p, 3);
  for (const p of src.medium) if (!srcWeights.has(p)) srcWeights.set(p, 2);
  for (const p of src.low) if (!srcWeights.has(p)) srcWeights.set(p, 1);

  const srcMax = [...srcWeights.values()].reduce((a, b) => a + b * b, 0);
  if (srcMax === 0) return [];

  const excludedSet = new Set(excludedEquipment.map((s) => s.toLowerCase()));
  const out: ReplacementSuggestion[] = [];

  for (const ex of exercises) {
    if (ex.kind !== 'strength' || ex.id === exerciseId) continue;
    if (ex.equipment && excludedSet.has(ex.equipment.toLowerCase())) continue;

    const cand = musclesForExercise(ex.id, ex.group);
    let dot = 0;
    let candNorm = 0;
    const candWeights = new Map<MusclePartId, number>();
    for (const p of cand.high) candWeights.set(p, 3);
    for (const p of cand.medium) if (!candWeights.has(p)) candWeights.set(p, 2);
    for (const p of cand.low) if (!candWeights.has(p)) candWeights.set(p, 1);

    for (const [p, w] of candWeights.entries()) {
      candNorm += w * w;
      const sw = srcWeights.get(p);
      if (sw) dot += sw * w;
    }
    if (dot <= 0 || candNorm === 0) continue;

    const sim = dot / Math.sqrt(srcMax * candNorm);
    const matchPct = Math.round(sim * 100);
    const sharedHigh = src.high
      .filter((p) => cand.high.includes(p))
      .map((p) => PART_BY_ID.get(p)!)
      .filter(Boolean);
    out.push({ exercise: ex, matchPct, sharedHigh });
  }

  return out
    .sort((a, b) => {
      if (b.sharedHigh.length !== a.sharedHigh.length) return b.sharedHigh.length - a.sharedHigh.length;
      if (b.matchPct !== a.matchPct) return b.matchPct - a.matchPct;
      return nameOf(a.exercise).localeCompare(nameOf(b.exercise), undefined, { sensitivity: 'base' });
    })
    .slice(0, limit);
}

export interface WorkoutPreset {
  id: string;
  label: string;
  groups: MuscleGroupId[];
}

export const WORKOUT_PRESETS: WorkoutPreset[] = [
  { id: 'legs', label: 'Legs', groups: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
  { id: 'push', label: 'Push', groups: ['chest', 'shoulders', 'triceps'] },
  { id: 'pull', label: 'Pull', groups: ['back', 'biceps', 'forearms'] },
  { id: 'arms', label: 'Arms', groups: ['biceps', 'triceps', 'forearms'] },
  { id: 'upper', label: 'Upper body', groups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'] },
  { id: 'full', label: 'Full body', groups: ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'core'] },
];

export interface SuggestedExerciseItem {
  exerciseId: string;
  sets: number;
  highHits: MusclePart[];
  improves: MusclePart[];
  hitsPriority: boolean;
}

/**
 * Deterministically builds a complete workout that covers every anatomical muscle part
 * in `targetGroups` at high intensity (respecting `excludedEquipment`).
 * Exercises addressing `priorityGroups` (e.g. underworked muscles over the last 7 days)
 * are prioritized earlier in the session and given 4 sets instead of 3.
 */
export function suggestCompleteWorkout(
  exercises: Exercise[],
  targetGroups: MuscleGroupId[],
  excludedEquipment: string[] = [],
  nameOf: (e: Exercise) => string = (e) => e.name,
  priorityGroups: MuscleGroupId[] = [],
  maxExercises = 8,
): SuggestedExerciseItem[] {
  const picked: SuggestedExerciseItem[] = [];
  const pickedIds: string[] = [];
  const prioritySet = new Set(priorityGroups);
  const groupById = new Map(exercises.map((e) => [e.id, e.group]));

  for (let step = 0; step < maxExercises; step++) {
    const cov = coverageForExercises(pickedIds, targetGroups, groupById);
    if (cov.allHigh) break;

    const ranked = rankExercisesForGroups(exercises, targetGroups, pickedIds, nameOf, excludedEquipment)
      .filter((r) => !pickedIds.includes(r.exercise.id) && r.benefitScore > 0);
    if (!ranked.length) break;

    // Slight boost for exercises whose high-intensity parts belong to prioritized (underworked) muscle groups
    const scored = ranked.map((r) => {
      const priorityImproves = r.improves.filter((p) => prioritySet.has(p.group)).length;
      const priorityHigh = r.highHits.filter((p) => prioritySet.has(p.group)).length;
      return {
        ...r,
        hitsPriority: priorityHigh > 0,
        weightedScore: r.benefitScore + priorityImproves * 2.5,
      };
    });

    scored.sort((a, b) => {
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      if (b.benefitScore !== a.benefitScore) return b.benefitScore - a.benefitScore;
      return nameOf(a.exercise).localeCompare(nameOf(b.exercise), undefined, { sensitivity: 'base' });
    });

    const best = scored[0];
    pickedIds.push(best.exercise.id);
    picked.push({
      exerciseId: best.exercise.id,
      sets: best.hitsPriority ? 4 : 3,
      highHits: best.highHits,
      improves: best.improves,
      hitsPriority: best.hitsPriority,
    });
  }

  return picked;
}
