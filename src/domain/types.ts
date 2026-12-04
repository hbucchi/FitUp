import type { Nutrients } from './nutrients';
import { t } from '../i18n';

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type Goal = 'cut' | 'recomp' | 'build';
export type DietType = 'omnivore' | 'vegetarian' | 'vegan' | 'pescatarian';

export const ALLERGENS = ['dairy', 'gluten', 'nuts', 'soy', 'eggs', 'shellfish'] as const;
export type Allergen = (typeof ALLERGENS)[number];

export interface ReminderSettings {
  waterEnabled: boolean;
  /** Hours between water reminders (1, 2, or 3). */
  waterIntervalHours: number;
  /** Start hour in 24h local time (e.g. 8). */
  waterStartHour: number;
  /** End hour in 24h local time (e.g. 20). */
  waterEndHour: number;
}

export interface Profile {
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number;
  activity: ActivityLevel;
  goal: Goal;
  createdAt: string;
  /** Dietary preference for food search & AI assistant context. */
  diet?: DietType;
  /** Food allergens / exclusions. */
  allergens?: Allergen[];
  /** Opt-in menstrual cycle tracking (female athletes). */
  cycleTracking?: boolean;
  /** Period start dates (YYYY-MM-DD, sorted ascending). */
  cycleStarts?: string[];
  /** Available gym equipment for exercise swaps (empty = all equipment). */
  equipment?: string[];
  /** Equipment the user wants to avoid (filtered out & auto-replaced in workouts). */
  excludedEquipment?: string[];
  /** Optional YYYY-MM-DD until which rank inactivity drain is paused (injury/illness/vacation). */
  rankPauseUntil?: string;
  /** Optional local reminder settings (water & substances). */
  reminders?: ReminderSettings;
}

/** Daily check-in. Scales are 1 (low) … 5 (high). */
export interface CheckIn {
  date: string; // YYYY-MM-DD
  sleepHours?: number;
  sleepQuality?: number;
  mood?: number;
  energy?: number;
  stress?: number;
  soreness?: number;
  /** Resting heart rate (bpm), e.g. synced from Health Connect / Samsung Health. */
  restingHr?: number;
  /** Average heart rate (bpm) over last 24h from Health Connect. */
  avgHr?: number;
  /** Daily step count from Health Connect. */
  steps?: number;
  note?: string;
}

export const SYMPTOM_KINDS = {
  headache: 'Headache',
  cramp: 'Cramp',
  pain: 'Pain',
  fatigue: 'Fatigue',
  nausea: 'Nausea',
  dizziness: 'Dizziness',
  digestion: 'Stomach',
  cold: 'Cold / flu',
  other: 'Other',
} as const;
export type SymptomKind = keyof typeof SYMPTOM_KINDS;

/** Something you felt: a headache, a cramp in the calf, knee pain… Severity 1 (mild) … 5 (severe). */
export interface Symptom {
  id: string;
  date: string;
  time?: string;
  kind: SymptomKind;
  severity: number;
  bodyPart?: string;
  note?: string;
  via?: 'manual' | 'agent';
}

/**
 * Bristol Stool Scale (Lewis & Heaton, 1997): 1–2 hard (constipation), 3–4 normal, 5–7 loose.
 * Stool form tracks how long food took to pass through the gut.
 */
export const BRISTOL = {
  1: 'Separate hard lumps',
  2: 'Lumpy, sausage-shaped',
  3: 'Sausage with cracks',
  4: 'Smooth and soft',
  5: 'Soft blobs',
  6: 'Mushy, ragged edges',
  7: 'Watery, no solid pieces',
} as const;
export type BristolType = keyof typeof BRISTOL;

export interface BowelMovement {
  id: string;
  date: string;
  time?: string;
  bristol: BristolType;
  note?: string;
  via?: 'manual' | 'agent';
}

/** Daily routine the user wants to track (skincare, massage, stretching, etc.). */
export interface Habit {
  id: string;
  name: string;
  createdAt: string;
}

/** Habits completed on a given day (keyed by date in Firestore). */
export interface HabitLog {
  date: string; // YYYY-MM-DD
  done: string[]; // Habit ids
}

export const SUGGESTED_HABITS = [
  'Skincare',
  'Massage',
  'Drink water',
  'Stretching',
  'Creatine',
  'Sunlight',
] as const;

/** Daily fluid intake (keyed by date in Firestore). */
export interface WaterLog {
  date: string; // YYYY-MM-DD
  ml: number;
  electrolytes?: boolean;
}

/** Reusable multi-ingredient meal or recipe. */
export interface SavedMealItem {
  foodId: string;
  foodName: string;
  quantity: number;
  unit: string;
  grams: number;
  nutrients: Nutrients;
}

export interface SavedMeal {
  id: string;
  name: string;
  servings: number;
  items: SavedMealItem[];
  createdAt: string;
}

/** Daily supplement or medication in the user's protocol. */
export interface Supplement {
  id: string;
  name: string;
  dose: string;
  timing?: string;
  /** Optional daily local notification time in 24h HH:MM format (e.g. "08:00", "21:00"). */
  reminderTime?: string;
}

/** Supplements taken on a given day (keyed by date in Firestore). */
export interface SupplementLog {
  date: string; // YYYY-MM-DD
  taken: string[]; // Supplement ids
}

export const SUGGESTED_SUPPLEMENTS: Omit<Supplement, 'id'>[] = [
  { name: 'Creatine monohydrate', dose: '5 g', timing: 'Daily' },
  { name: 'Vitamin D3', dose: '2000 IU', timing: 'With meal' },
  { name: 'Omega-3 (EPA/DHA)', dose: '2 g', timing: 'With meal' },
  { name: 'Magnesium glycinate', dose: '300 mg', timing: 'Evening' },
];

export const TRIAL_KINDS = {
  squat_5rm: { label: 'Squat 5RM', unit: 'kg', lowerBetter: false },
  bench_5rm: { label: 'Bench press 5RM', unit: 'kg', lowerBetter: false },
  deadlift_5rm: { label: 'Deadlift 5RM', unit: 'kg', lowerBetter: false },
  pullups_max: { label: 'Max pull-ups', unit: 'reps', lowerBetter: false },
  pushups_max: { label: 'Max push-ups', unit: 'reps', lowerBetter: false },
  plank_sec: { label: 'Plank hold', unit: 's', lowerBetter: false },
  run_5k_min: { label: '5 km run', unit: 'min', lowerBetter: true },
  cooper_12min_km: { label: 'Cooper 12-min run', unit: 'km', lowerBetter: false },
} as const;
export type TrialKind = keyof typeof TRIAL_KINDS;

export interface TrialResult {
  id: string;
  date: string; // YYYY-MM-DD
  kind: TrialKind;
  value: number;
  note?: string;
}

/** Weigh-ins and optional tape measurements over time. */
export interface BodyLog {
  date: string; // YYYY-MM-DD
  weightKg: number;
  bodyFatPct?: number;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
}

export interface Portion {
  /** e.g. "cup, chopped", "large", "slice" */
  label: string;
  /** grams for ONE of this portion */
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  category: string;
  source: string; // "USDA Foundation" | "USDA SR Legacy" | "Custom"
  brand?: string;
  /** per 100 g */
  nutrients: Nutrients;
  portions: Portion[];
  /** EAN/UPC for packaged products */
  barcode?: string;
  /** how a calculated recipe was built */
  recipe?: string;
}

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack', 'pre-workout', 'post-workout'] as const;
export type Meal = (typeof MEALS)[number];

export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: t('Breakfast'),
  lunch: t('Lunch'),
  dinner: t('Dinner'),
  snack: t('Snacks'),
  'pre-workout': t('Pre-workout'),
  'post-workout': t('Post-workout'),
};

export interface FoodEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  meal: Meal;
  foodId: string;
  /** Snapshot so the diary survives catalog changes. */
  foodName: string;
  quantity: number;
  /** "g" or a Portion label */
  unit: string;
  grams: number;
  nutrients: Nutrients; // already scaled to `grams`
  via?: 'manual' | 'voice' | 'agent';
  /** the user's own words for this item (voice and assistant logging) */
  said?: string;
}

export type ExerciseKind = 'aerobic' | 'strength';

export interface Exercise {
  id: string;
  name: string;
  kind: ExerciseKind;
  /** aerobic: modality, strength: primary muscle group */
  group: string;
  equipment?: string;
  /** Metabolic equivalent (Compendium of Physical Activities). */
  met: number;
  /** Whether distance is a meaningful metric. */
  distance?: boolean;
  custom?: boolean;
}

export interface StrengthSet {
  reps: number;
  weightKg: number;
  /** Repetitions in reserve (0 = failure, 1–5 = reps left in tank). */
  rir?: number;
  /** Time spent executing this set, in seconds. */
  workSec?: number;
  /** Time spent resting immediately before this set, in seconds. */
  restBeforeSec?: number;
  /** True for the first set of the first exercise (started fully rested). */
  fullyRested?: boolean;
}

export interface TrainingEntry {
  id: string;
  date: string;
  time?: string;
  exerciseId: string;
  exerciseName: string;
  kind: ExerciseKind;
  durationMin: number;
  distanceKm?: number;
  sets?: StrengthSet[];
  kcal: number;
  /** energy above resting (what extra activity adds to the food budget) */
  netKcal?: number;
  /** Session RPE (1–10) for workload / ACWR tracking. */
  sRpe?: number;
  /** Aerobic heart-rate zone (1–5). */
  hrZone?: 1 | 2 | 3 | 4 | 5;
  /** Optional average heart rate (bpm). */
  avgHr?: number;
  notes?: string;
  /** set when this was logged as part of a planned session */
  planSessionId?: string;
  /** true when logged as part of the monthly safe submaximal e1RM evaluation */
  evaluation?: boolean;
}

// ── Objective & levels ─────────────────────────────────────────
export type Experience = 'novice' | 'intermediate' | 'advanced';

export interface BodySnapshot {
  date: string;
  weightKg: number;
  bodyFatPct: number;
  leanKg: number;
  fatKg: number;
}

export interface Objective {
  createdAt: string;
  experience: Experience;
  start: BodySnapshot;
  target: { bodyFatPct: number; ffmiNorm: number; leanKg: number; fatKg: number; weightKg: number };
  targetDate?: string;
  /** highest level index the user has already been shown (for level-up moments) */
  /** legacy (ranks moved to training points) */
  levelSeen?: number;
}

// ── Training plans ─────────────────────────────────────────────
/**
 * compound/isolation — hypertrophy & strength work
 * power        — jumps, throws, explosive lifts: low reps, full recovery, maximal intent
 * prehab       — robustness / injury-prevention work (Nordics, Copenhagen, rotator cuff, core)
 * conditioning — intervals: rounds × work/rest
 * cardio       — continuous aerobic work in minutes
 */
export type SlotKind = 'compound' | 'isolation' | 'power' | 'prehab' | 'conditioning' | 'cardio';

export interface PlannedExercise {
  exerciseId: string;
  name: string;
  kind: SlotKind;
  sets: number;
  repsMin: number;
  repsMax: number;
  /** repetitions in reserve on the last set */
  rir: number;
  restSec: number;
  /** cardio / conditioning: total minutes */
  minutes?: number;
  /** conditioning: rounds of work/rest */
  rounds?: number;
  workSec?: number;
  note?: string;
}

export type SessionStatus = 'planned' | 'done' | 'skipped';

export interface PlannedSession {
  id: string;
  planId: string;
  date: string;
  /** 1-based week of the plan */
  week: number;
  /** order within the plan (stable, used to keep sequence when rescheduling) */
  order: number;
  phase: 'accumulation' | 'deload';
  focus: string;
  title: string;
  exercises: PlannedExercise[];
  status: SessionStatus;
  originalDate?: string;
  note?: string;
  completedAt?: string;
}

/** Which pre-designed week runs in a given plan week. The content is deterministic; only the choice varies. */
export type WeekVariant = 'standard' | 'repeat' | 'lighter' | 'condensed' | 'skip-deload';

export interface WeekChoice {
  week: number;
  /** index into the program's week structure whose loading this week uses */
  step: number;
  variant: WeekVariant;
  by: 'plan' | 'rules' | 'assistant' | 'you';
  reason?: string;
}

export interface ActivePlan {
  id: string;
  programId: string;
  name: string;
  weeks: number;
  startDate: string;
  endDate: string;
  /** 0 = Sunday … 6 = Saturday */
  trainingDays: number[];
  createdAt: string;
  /** length of the program's progression (the week structure); `weeks` can grow with repeats */
  structureWeeks?: number;
  choices?: WeekChoice[];
}

// ── Nutrition plan ─────────────────────────────────────────────
export interface MacroDay {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface NutritionPlan {
  createdAt: string;
  updatedAt: string;
  phase: Goal;
  /** target body-weight change, % per week (negative = loss) */
  targetRatePct: number;
  training: MacroDay;
  rest: MacroDay;
  fiber: number;
  mealsPerDay: number;
  /** grams of protein per meal */
  proteinPerMeal: number;
}

export interface PlanReview {
  id: string;
  date: string;
  by: 'rules' | 'assistant';
  summary: string;
  changes: string[];
}
