import type { ActivePlan, CheckIn, PlannedSession, Symptom, TrainingEntry } from './types';
import { addDays, planChoices, planWeekStart, weekStructure, type WeekOption } from './programs';
import { t } from '../i18n';

/**
 * Picking next week's (pre-designed) week from your recent history.
 *
 * Signals
 *  - adherence: sessions done ÷ sessions due, last 14 days
 *  - strength trend: estimated 1-rep max (Epley: kg × (1 + reps/30)) on each lift, latest session vs
 *    the one before, over the last 4 weeks
 *  - weeks since the last lighter week
 *
 * Rules (also the baseline the AI coach sees)
 *  1. adherence < 50 %  → condensed week (fewer, longer sessions you can actually complete)
 *  2. adherence < 75 %  → repeat last week (consolidate before adding load)
 *  3. poor recovery over the last 7 days (≥ 3 check-ins: sleep < 6 h, energy ≤ 2 or soreness ≥ 4
 *     on average) → lighter week now
 *  4. lifts declining (≥ 2, more down than up) → lighter week now
 *  5. 6+ weeks without a lighter week → lighter week now
 *  6. scheduled lighter week, but adherence high, lifts climbing and recovery fine → skip it (it
 *     doesn't add muscle by itself — Coleman 2024)
 *  7. otherwise → progress as planned
 */

export interface TrainingSignals {
  due: number;
  done: number;
  adherence?: number;
  improved: number;
  declined: number;
  trends: { name: string; changePct: number }[];
  weeksSinceLighter: number;
  /** last 7 days of check-ins */
  recovery: { checkIns: number; sleepAvg?: number; energyAvg?: number; sorenessAvg?: number; moodAvg?: number; severePain?: Symptom; poor: boolean };
}

const avg = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
};

export function recoverySignals(checkIns: CheckIn[], today: string, symptoms: Symptom[] = []): TrainingSignals['recovery'] {
  const recent = checkIns.filter((c) => c.date >= addDays(today, -7) && c.date <= today);
  const sleepAvg = avg(recent.map((c) => c.sleepHours));
  const energyAvg = avg(recent.map((c) => c.energy));
  const sorenessAvg = avg(recent.map((c) => c.soreness));
  const moodAvg = avg(recent.map((c) => c.mood));
  // pain rated 4–5 in the last 5 days counts on its own
  const severePain = symptoms
    .filter((s) => s.kind === 'pain' && s.severity >= 4 && s.date >= addDays(today, -5) && s.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const poor = !!severePain || (recent.length >= 3 && ((sleepAvg ?? 8) < 6 || (energyAvg ?? 3) <= 2 || (sorenessAvg ?? 3) >= 4));
  return { checkIns: recent.length, sleepAvg, energyAvg, sorenessAvg, moodAvg, severePain, poor };
}

const e1rm = (kg: number, reps: number) => kg * (1 + reps / 30);

export function trainingSignals(plan: ActivePlan, sessions: PlannedSession[], training: TrainingEntry[], today: string, targetWeek: number, checkIns: CheckIn[] = [], symptoms: Symptom[] = []): TrainingSignals {
  const from = addDays(today, -14);
  const due = sessions.filter((s) => s.date >= from && s.date < today);
  const done = due.filter((s) => s.status === 'done').length;

  // per-exercise best e1RM per day, last 28 days
  const since = addDays(today, -28);
  const byEx = new Map<string, { name: string; points: { date: string; best: number }[] }>();
  for (const t of training) {
    if (t.date < since || t.date > today || !t.sets?.length) continue;
    const best = Math.max(...t.sets.filter((s) => s.weightKg > 0 && s.reps > 0).map((s) => e1rm(s.weightKg, s.reps)), 0);
    if (!best) continue;
    const entry = byEx.get(t.exerciseId) ?? { name: t.exerciseName, points: [] };
    const sameDay = entry.points.find((p) => p.date === t.date);
    if (sameDay) sameDay.best = Math.max(sameDay.best, best);
    else entry.points.push({ date: t.date, best });
    byEx.set(t.exerciseId, entry);
  }
  const trends: TrainingSignals['trends'] = [];
  for (const { name, points } of byEx.values()) {
    if (points.length < 2) continue;
    points.sort((a, b) => a.date.localeCompare(b.date));
    const [prev, last] = points.slice(-2);
    trends.push({ name, changePct: ((last.best - prev.best) / prev.best) * 100 });
  }

  // weeks since a lighter week (scheduled deload or a chosen lighter week)
  const structure = weekStructure(plan.structureWeeks ?? plan.weeks);
  let weeksSinceLighter = 0;
  for (const c of [...planChoices(plan)].filter((c) => c.week < targetWeek).reverse()) {
    const lighter = c.variant === 'lighter' || (c.variant !== 'skip-deload' && structure[c.step]?.phase === 'deload');
    if (lighter) break;
    weeksSinceLighter++;
  }

  return {
    due: due.length,
    done,
    adherence: due.length >= 3 ? done / due.length : undefined,
    improved: trends.filter((t) => t.changePct > 1).length,
    declined: trends.filter((t) => t.changePct < -2).length,
    trends,
    weeksSinceLighter,
    recovery: recoverySignals(checkIns, today, symptoms),
  };
}

/** The plan week the review decides: the first one that hasn't started yet. */
export function targetWeek(plan: ActivePlan, sessions: PlannedSession[], today: string): number | undefined {
  for (let w = 1; w <= plan.weeks; w++) {
    const start = planWeekStart(plan, w);
    const inWeek = sessions.filter((s) => s.week === w);
    if (start >= today && !inWeek.some((s) => s.status === 'done')) return w;
  }
  return undefined;
}

export function chooseByRules(options: WeekOption[], s: TrainingSignals): { option: WeekOption; reason: string } {
  const get = (id: WeekOption['id']) => options.find((o) => o.id === id);
  const standard = get('standard')!;
  const pct = s.adherence != null ? Math.round(s.adherence * 100) : undefined;
  if (s.adherence != null && s.adherence < 0.5 && get('condensed'))
    return { option: get('condensed')!, reason: t('{done} of {due} sessions done — a shorter week you can finish.', { done: s.done, due: s.due }) };
  if (s.adherence != null && s.adherence < 0.75 && get('repeat'))
    return { option: get('repeat')!, reason: t('{pct}% of sessions done — repeat before progressing.', { pct: pct ?? 0 }) };
  if (s.recovery.poor && get('lighter')) {
    const r = s.recovery;
    if (r.severePain) return { option: get('lighter')!, reason: r.severePain.bodyPart ? t('{part} pain rated {n}/5 — lighter week.', { part: r.severePain.bodyPart, n: r.severePain.severity }) : t('Pain rated {n}/5 — lighter week.', { n: r.severePain.severity }) };
    const why = (r.sleepAvg ?? 8) < 6 ? t('sleep averaged {h} h', { h: r.sleepAvg!.toFixed(1) }) : (r.energyAvg ?? 3) <= 2 ? t('energy has been low') : t('soreness has been high');
    return { option: get('lighter')!, reason: t('Recovery is low ({why}) — lighter week.', { why }) };
  }
  if (s.declined >= 2 && s.declined > s.improved && get('lighter'))
    return { option: get('lighter')!, reason: t('{n} lifts went down — time to recover.', { n: s.declined }) };
  if (s.weeksSinceLighter >= 6 && get('lighter'))
    return { option: get('lighter')!, reason: t('{n} weeks without a break — time to recover.', { n: s.weeksSinceLighter }) };
  if (get('skip-deload') && s.adherence != null && s.adherence >= 0.9 && s.improved >= 2 && s.declined === 0 && !s.recovery.poor)
    return { option: get('skip-deload')!, reason: t('Strong weeks — no break needed.') };
  return {
    option: standard,
    reason: s.adherence == null ? t('Following the plan.') : t('{pct}% of sessions done — keep progressing.', { pct: pct ?? 0 }),
  };
}

/**
 * Smart double-progression suggestion (T-03):
 * When every working set hit the top of the rep range (and RIR wasn't below target), add load.
 */
export function doubleProgressionHint(
  prevSets: { reps: number; weightKg: number; rir?: number }[] | undefined,
  repsMin: number,
  repsMax: number,
  targetRir: number,
  isIsolation = false,
): { action: 'add-weight' | 'add-reps'; weightKg?: number; text: string } | undefined {
  if (!prevSets?.length) return undefined;
  const maxW = Math.max(...prevSets.map((s) => s.weightKg));
  const allTop = prevSets.every((s) => s.reps >= repsMax && (s.rir == null || s.rir >= Math.max(0, targetRir - 1)));
  if (allTop && maxW > 0) {
    const inc = isIsolation || maxW < 25 ? 1.25 : 2.5;
    const nextW = Math.round((maxW + inc) * 4) / 4;
    return { action: 'add-weight', weightKg: nextW, text: t('Hit top reps last time — try {w} kg', { w: nextW }) };
  }
  const avgReps = Math.round(prevSets.reduce((a, b) => a + b.reps, 0) / prevSets.length);
  const nextRep = Math.min(repsMax, Math.max(repsMin, avgReps + 1));
  return { action: 'add-reps', weightKg: maxW || undefined, text: t('Aim for {r} reps at {w} kg', { r: nextRep, w: maxW }) };
}

/**
 * Acute:Chronic Workload Ratio (ACWR, T-07) using session-RPE × duration (default RPE 6 if unset).
 * Acute = last 7 days load; Chronic = 28-day weekly average. > 1.5 signals a spike in injury risk.
 */
export function workloadACWR(entries: TrainingEntry[], today: string): { acute: number; chronic: number; ratio?: number; status: 'low' | 'sweet' | 'high' | 'none' } {
  const from7 = addDays(today, -6);
  const from28 = addDays(today, -27);
  let acute = 0;
  let total28 = 0;
  for (const e of entries) {
    if (e.date < from28 || e.date > today) continue;
    const load = e.durationMin * (e.sRpe ?? (e.kind === 'strength' ? 7 : 6));
    total28 += load;
    if (e.date >= from7) acute += load;
  }
  const chronic = total28 / 4;
  if (chronic < 60) return { acute: Math.round(acute), chronic: Math.round(chronic), status: 'none' };
  const ratio = Math.round((acute / chronic) * 100) / 100;
  const status = ratio > 1.5 ? 'high' : ratio < 0.8 ? 'low' : 'sweet';
  return { acute: Math.round(acute), chronic: Math.round(chronic), ratio, status };
}

/** Map a logged pain body part (en/pt) to exercise muscle groups that load it (T-08). */
export function affectedMuscleGroups(bodyPart: string | undefined): string[] {
  if (!bodyPart) return [];
  const s = bodyPart.toLowerCase();
  const out = new Set<string>();
  if (/shoulder|ombro|rotator|manguito|delt/.test(s)) { out.add('Shoulders'); out.add('Chest'); out.add('Back'); }
  if (/knee|joelho|quad|patella/.test(s)) { out.add('Quads'); out.add('Legs'); }
  if (/hamstring|posterior|coxa|calf|panturrilha|ankle|tornozelo/.test(s)) { out.add('Hamstrings'); out.add('Calves'); out.add('Legs'); }
  if (/back|lombar|spine|coluna|glute|hip|quadril/.test(s)) { out.add('Back'); out.add('Hamstrings'); out.add('Glutes'); out.add('Quads'); }
  if (/elbow|cotovelo|wrist|punho|forearm|bicep|tricep/.test(s)) { out.add('Biceps'); out.add('Triceps'); out.add('Chest'); out.add('Back'); }
  if (/chest|peito|pec/.test(s)) { out.add('Chest'); }
  return [...out];
}

/** Weekly hard sets per primary muscle group over the last 7 days (T-05). */
export function weeklyMuscleSets(entries: TrainingEntry[], exercises: { id: string; group: string; kind: string }[], today: string): { group: string; sets: number }[] {
  const from = addDays(today, -6);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (e.date < from || e.date > today || e.kind !== 'strength' || !e.sets?.length) continue;
    const ex = byId.get(e.exerciseId);
    const group = ex?.group ?? 'Other';
    counts.set(group, (counts.get(group) ?? 0) + e.sets.length);
  }
  return [...counts.entries()].map(([group, sets]) => ({ group, sets })).sort((a, b) => b.sets - a.sets);
}
