import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ActivePlan, BodyLog, BowelMovement, CheckIn, Habit, HabitLog, SavedMeal, Supplement, SupplementLog, Symptom, Exercise, Food, FoodEntry, NutritionPlan, Objective, PlanReview, PlannedSession, Profile, TrainingEntry, TrialResult, WaterLog } from '../domain/types';

/**
 * Local-first app state. Persisted to localStorage for the MVP; the same shape
 * maps 1:1 onto Firestore collections (users/{uid}/foodEntries, …) for the online version.
 */
export interface AppState {
  /** Firebase uid whose data this local copy belongs to (undefined = local-only data). */
  ownerUid?: string;
  profile?: Profile;
  bodyLog: BodyLog[];
  customFoods: Food[];
  customExercises: Exercise[];
  foodEntries: FoodEntry[];
  trainingEntries: TrainingEntry[];
  recentFoodIds: string[];
  objective?: Objective;
  activePlan?: ActivePlan;
  nutritionPlan?: NutritionPlan;
  plannedSessions: PlannedSession[];
  reviews: PlanReview[];
  checkIns: CheckIn[];
  symptoms: Symptom[];
  bowelMovements: BowelMovement[];
  habits: Habit[];
  habitLogs: HabitLog[];
  waterLogs: WaterLog[];
  savedMeals: SavedMeal[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  trials: TrialResult[];
  /** Per-exercise persistent setup notes (seat height, pin, grip width). */
  exerciseNotes: Record<string, string>;
  /** highest training rank already celebrated (index into RANKS); undefined until first computed */
  rankSeen?: number;

  setRankSeen: (n: number) => void;
  setProfile: (p: Profile) => void;
  logBody: (b: BodyLog) => void;
  saveCustomFood: (f: Food) => void;
  deleteCustomFood: (id: string) => void;
  addFoodEntries: (e: FoodEntry[]) => void;
  updateFoodEntry: (e: FoodEntry) => void;
  removeFoodEntry: (id: string) => void;
  addTraining: (t: TrainingEntry) => void;
  updateTraining: (t: TrainingEntry) => void;
  removeTraining: (id: string) => void;
  saveCustomExercise: (e: Exercise) => void;
  setObjective: (o: Objective | undefined) => void;
  setNutritionPlan: (n: NutritionPlan | undefined) => void;
  /** start a plan: future open sessions of any previous plan are removed, history is kept */
  startPlan: (plan: ActivePlan, sessions: PlannedSession[], today: string) => void;
  endPlan: (today: string) => void;
  addPlannedSession: (session: PlannedSession) => void;
  removePlannedSession: (id: string) => void;
  updateSessions: (sessions: PlannedSession[]) => void;
  /** apply a week choice: open sessions of this plan from `fromWeek` on are replaced */
  replacePlanFrom: (plan: ActivePlan, fromWeek: number, sessions: PlannedSession[]) => void;
  addReview: (r: PlanReview) => void;
  saveCheckIn: (c: CheckIn) => void;
  removeCheckIn: (date: string) => void;
  saveSymptom: (s: Symptom) => void;
  removeSymptom: (id: string) => void;
  saveBowel: (b: BowelMovement) => void;
  removeBowel: (id: string) => void;
  saveHabit: (h: Habit) => void;
  removeHabit: (id: string) => void;
  toggleHabit: (date: string, habitId: string) => void;
  setHabitDone: (date: string, habitId: string, done: boolean) => void;
  addWater: (date: string, deltaMl: number, electrolytes?: boolean) => void;
  setWater: (w: WaterLog) => void;
  saveSavedMeal: (m: SavedMeal) => void;
  removeSavedMeal: (id: string) => void;
  saveSupplement: (s: Supplement) => void;
  removeSupplement: (id: string) => void;
  toggleSupplement: (date: string, supplementId: string) => void;
  saveTrial: (tr: TrialResult) => void;
  removeTrial: (id: string) => void;
  setExerciseNote: (exerciseId: string, note: string) => void;
  resetAll: () => void;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

const empty = {
  ownerUid: undefined,
  profile: undefined,
  bodyLog: [],
  customFoods: [],
  customExercises: [],
  foodEntries: [],
  trainingEntries: [],
  recentFoodIds: [],
  objective: undefined,
  rankSeen: undefined,
  activePlan: undefined,
  nutritionPlan: undefined,
  plannedSessions: [],
  reviews: [],
  checkIns: [],
  symptoms: [],
  bowelMovements: [],
  habits: [],
  habitLogs: [],
  waterLogs: [],
  savedMeals: [],
  supplements: [],
  supplementLogs: [],
  trials: [],
  exerciseNotes: {} as Record<string, string>,
};

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      ...empty,
      setProfile: (profile) => set({ profile }),
      logBody: (b) =>
        set((s) => ({
          bodyLog: [...s.bodyLog.filter((x) => x.date !== b.date), b].sort((a, z) => a.date.localeCompare(z.date)),
          profile: s.profile
            ? { ...s.profile, weightKg: b.weightKg, bodyFatPct: b.bodyFatPct ?? s.profile.bodyFatPct }
            : s.profile,
        })),
      saveCustomFood: (f) =>
        set((s) => ({ customFoods: [f, ...s.customFoods.filter((x) => x.id !== f.id)] })),
      deleteCustomFood: (id) => set((s) => ({ customFoods: s.customFoods.filter((x) => x.id !== id) })),
      addFoodEntries: (entries) =>
        set((s) => ({
          foodEntries: [...s.foodEntries, ...entries],
          recentFoodIds: [...new Set([...entries.map((e) => e.foodId).reverse(), ...s.recentFoodIds])].slice(0, 40),
        })),
      updateFoodEntry: (e) => set((s) => ({ foodEntries: s.foodEntries.map((x) => (x.id === e.id ? e : x)) })),
      removeFoodEntry: (id) => set((s) => ({ foodEntries: s.foodEntries.filter((x) => x.id !== id) })),
      addTraining: (t) => set((s) => ({ trainingEntries: [...s.trainingEntries, t] })),
      updateTraining: (t) => set((s) => ({ trainingEntries: s.trainingEntries.map((x) => (x.id === t.id ? t : x)) })),
      removeTraining: (id) => set((s) => ({ trainingEntries: s.trainingEntries.filter((x) => x.id !== id) })),
      saveCustomExercise: (e) =>
        set((s) => ({ customExercises: [e, ...s.customExercises.filter((x) => x.id !== e.id)] })),
      setObjective: (objective) => set({ objective }),
      setRankSeen: (rankSeen) => set({ rankSeen }),
      setNutritionPlan: (nutritionPlan) => set({ nutritionPlan }),
      startPlan: (plan, sessions, today) =>
        set((s) => ({
          activePlan: plan,
          plannedSessions: [...s.plannedSessions.filter((x) => x.status !== 'planned' || x.date < today), ...sessions],
        })),
      endPlan: (today) =>
        set((s) => ({ activePlan: undefined, plannedSessions: s.plannedSessions.filter((x) => x.status !== 'planned' || x.date < today) })),
      addPlannedSession: (session) =>
        set((s) => ({ plannedSessions: [...s.plannedSessions.filter((x) => x.id !== session.id), session] })),
      removePlannedSession: (id) =>
        set((s) => ({ plannedSessions: s.plannedSessions.filter((x) => x.id !== id) })),
      updateSessions: (changed) =>
        set((s) => {
          const byId = new Map(changed.map((x) => [x.id, x]));
          return { plannedSessions: s.plannedSessions.map((x) => byId.get(x.id) ?? x) };
        }),
      replacePlanFrom: (plan, fromWeek, sessions) =>
        set((s) => ({
          activePlan: plan,
          plannedSessions: [
            ...s.plannedSessions.filter((x) => x.planId !== plan.id || x.week < fromWeek || x.status !== 'planned'),
            ...sessions,
          ],
        })),
      addReview: (r) => set((s) => ({ reviews: [r, ...s.reviews].slice(0, 15) })),
      saveCheckIn: (c) =>
        set((s) => ({ checkIns: [...s.checkIns.filter((x) => x.date !== c.date), c].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeCheckIn: (date) => set((s) => ({ checkIns: s.checkIns.filter((c) => c.date !== date) })),
      saveSymptom: (x) => set((s) => ({ symptoms: [...s.symptoms.filter((y) => y.id !== x.id), x] })),
      removeSymptom: (id) => set((s) => ({ symptoms: s.symptoms.filter((y) => y.id !== id) })),
      saveBowel: (x) => set((s) => ({ bowelMovements: [...(s.bowelMovements ?? []).filter((y) => y.id !== x.id), x] })),
      removeBowel: (id) => set((s) => ({ bowelMovements: (s.bowelMovements ?? []).filter((y) => y.id !== id) })),
      saveHabit: (h) => set((s) => {
        const list = s.habits ?? [];
        const exists = list.some((x) => x.id === h.id);
        return { habits: exists ? list.map((x) => (x.id === h.id ? h : x)) : [...list, h] };
      }),
      removeHabit: (id) => set((s) => ({
        habits: (s.habits ?? []).filter((x) => x.id !== id),
        habitLogs: (s.habitLogs ?? [])
          .map((l) => (l.done.includes(id) ? { ...l, done: l.done.filter((x) => x !== id) } : l))
          .filter((l) => l.done.length > 0),
      })),
      toggleHabit: (date, habitId) => set((s) => {
        const logs = s.habitLogs ?? [];
        const cur = logs.find((l) => l.date === date);
        const has = cur?.done.includes(habitId) ?? false;
        const done = has ? cur!.done.filter((x) => x !== habitId) : [...(cur?.done ?? []), habitId];
        const rest = logs.filter((l) => l.date !== date);
        return { habitLogs: done.length ? [...rest, { date, done }].sort((a, b) => a.date.localeCompare(b.date)) : rest };
      }),
      setHabitDone: (date, habitId, isDone) => set((s) => {
        const logs = s.habitLogs ?? [];
        const cur = logs.find((l) => l.date === date);
        const has = cur?.done.includes(habitId) ?? false;
        if (has === isDone) return s;
        const done = isDone ? [...(cur?.done ?? []), habitId] : (cur?.done ?? []).filter((x) => x !== habitId);
        const rest = logs.filter((l) => l.date !== date);
        return { habitLogs: done.length ? [...rest, { date, done }].sort((a, b) => a.date.localeCompare(b.date)) : rest };
      }),
      addWater: (date, deltaMl, electrolytes) => set((s) => {
        const logs = s.waterLogs ?? [];
        const cur = logs.find((l) => l.date === date);
        const ml = Math.max(0, (cur?.ml ?? 0) + deltaMl);
        const elec = electrolytes ?? cur?.electrolytes;
        const rest = logs.filter((l) => l.date !== date);
        if (ml === 0 && !elec) return { waterLogs: rest };
        return { waterLogs: [...rest, { date, ml, ...(elec ? { electrolytes: true } : {}) }].sort((a, b) => a.date.localeCompare(b.date)) };
      }),
      setWater: (w) => set((s) => {
        const rest = (s.waterLogs ?? []).filter((l) => l.date !== w.date);
        if (w.ml <= 0 && !w.electrolytes) return { waterLogs: rest };
        return { waterLogs: [...rest, w].sort((a, b) => a.date.localeCompare(b.date)) };
      }),
      saveSavedMeal: (m) => set((s) => ({ savedMeals: [m, ...(s.savedMeals ?? []).filter((x) => x.id !== m.id)] })),
      removeSavedMeal: (id) => set((s) => ({ savedMeals: (s.savedMeals ?? []).filter((x) => x.id !== id) })),
      saveSupplement: (sup) => set((s) => {
        const list = s.supplements ?? [];
        const exists = list.some((x) => x.id === sup.id);
        return { supplements: exists ? list.map((x) => (x.id === sup.id ? sup : x)) : [...list, sup] };
      }),
      removeSupplement: (id) => set((s) => ({
        supplements: (s.supplements ?? []).filter((x) => x.id !== id),
        supplementLogs: (s.supplementLogs ?? [])
          .map((l) => (l.taken.includes(id) ? { ...l, taken: l.taken.filter((x) => x !== id) } : l))
          .filter((l) => l.taken.length > 0),
      })),
      toggleSupplement: (date, supId) => set((s) => {
        const logs = s.supplementLogs ?? [];
        const cur = logs.find((l) => l.date === date);
        const has = cur?.taken.includes(supId) ?? false;
        const taken = has ? cur!.taken.filter((x) => x !== supId) : [...(cur?.taken ?? []), supId];
        const rest = logs.filter((l) => l.date !== date);
        return { supplementLogs: taken.length ? [...rest, { date, taken }].sort((a, b) => a.date.localeCompare(b.date)) : rest };
      }),
      saveTrial: (tr) => set((s) => ({ trials: [...(s.trials ?? []).filter((x) => x.id !== tr.id), tr].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeTrial: (id) => set((s) => ({ trials: (s.trials ?? []).filter((x) => x.id !== id) })),
      setExerciseNote: (exerciseId, note) => set((s) => {
        const next = { ...(s.exerciseNotes ?? {}) };
        if (note.trim()) next[exerciseId] = note.trim();
        else delete next[exerciseId];
        return { exerciseNotes: next };
      }),
      resetAll: () => set({ ...empty }),
    }),
    { name: 'micenae:v1', version: 1 },
  ),
);
