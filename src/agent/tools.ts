import type { BowelMovement, BristolType, CheckIn, Exercise, Food, FoodEntry, Meal, Symptom, SymptomKind, TrainingEntry } from '../domain/types';
import { BRISTOL, SYMPTOM_KINDS } from '../domain/types';
import { replyLanguage } from '../i18n';
import { MEALS } from '../domain/types';
import { scaleNutrients } from '../domain/nutrients';
import { gramsFor } from '../domain/portions';
import { INTENSITY, MINUTES_PER_SET, type Intensity } from '../domain/exercises';
import { estimateActivity } from '../domain/energy';
import { normalize, search, type SearchIndex } from '../data/search';
import { uid, useStore } from '../data/store';

/** Provider-neutral tool definition (JSON Schema input). */
export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export type LoggedItem =
  | { kind: 'food'; entry: FoodEntry }
  | { kind: 'training'; entry: TrainingEntry }
  | { kind: 'checkin'; entry: CheckIn & { id: string }; previous?: CheckIn }
  | { kind: 'symptom'; entry: Symptom }
  | { kind: 'bowel'; entry: BowelMovement }
  | { kind: 'habit'; entry: { id: string; habitId: string; name: string; date: string; created?: boolean } }
  | { kind: 'water'; entry: { id: string; date: string; ml: number; electrolytes?: boolean } };

export interface AgentContext {
  date: string;
  index: SearchIndex;
  byId: Map<string, Food>;
  boost?: Record<string, number>;
  exercises: Exercise[];
  weightKg: number;
  /** filled while the agent runs */
  logged: LoggedItem[];
  /** the day's check-in as it was before this run (for undo); null = there was none */
  checkInBefore?: CheckIn | null;
  created: Map<string, Food>;
  /** food ids returned by search_foods in this run — the only ones log_food accepts */
  seen?: Set<string>;
  /** offer create_food (an AI estimate) when nothing in the database matches */
  allowEstimates?: boolean;
}

const HHMM = { type: 'string', pattern: '^\\d{2}:\\d{2}$', description: '24h time, e.g. "13:30"' };

export const TOOLS: ToolDef[] = [
  {
    name: 'search_foods',
    description:
      "Search the food database (USDA FoodData Central, the Brazilian TACO table and the user's own foods) for ONE food. Give 1–4 short phrasings of the same food — the user's own words plus the generic database-style names in English and/or Portuguese, e.g. [\"frango grelhado\", \"frango peito grelhado\", \"chicken breast grilled\"]. Returns up to 10 database records with nutrients per 100 g and the household portions you can log with.",
    input_schema: {
      type: 'object',
      properties: {
        queries: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4, description: 'Different phrasings of the same single food' },
      },
      required: ['queries'],
    },
  },
  {
    name: 'regex_foods',
    description:
      "List EVERY database food whose name matches a regular expression (case- and accent-insensitive), to compare variants side by side before choosing — e.g. \"^Feijão, .*cozido\", \"^Chicken, .*breast.*(grilled|roasted)\", \"^Rice, (white|brown).*cooked\". Names look like \"Egg, whole, cooked, scrambled\" (USDA) or \"Arroz, tipo 1, cozido\" (TACO). Returns up to 40 matches (shortest names first) with nutrients per 100 g and portion labels, plus the total count; narrow the pattern if there are too many.",
    input_schema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'JavaScript regular expression, matched against the food name' },
        exclude: { type: 'string', description: 'Optional regular expression; names matching it are dropped (e.g. "raw|cru|dry|powder")' },
      },
      required: ['pattern'],
    },
  },
  {
    name: 'log_food',
    description:
      "Write one food entry to the diary. food_id MUST be an id returned by search_foods or regex_foods in this conversation — nutrients are taken from that database record. `unit` must be 'g' or EXACTLY one of that food's portion labels; quantity is how many of that unit.",
    input_schema: {
      type: 'object',
      properties: {
        said: { type: 'string', description: "The user's words for this item, e.g. \"two scrambled eggs\"" },
        food_id: { type: 'string' },
        quantity: { type: 'number', exclusiveMinimum: 0 },
        unit: { type: 'string' },
        meal: { type: 'string', enum: [...MEALS] },
        time: HHMM,
        confirm_large: { type: 'boolean', description: 'Only when the user really ate more than 1.5 kg / 2500 kcal of this item' },
      },
      required: ['said', 'food_id', 'quantity', 'unit', 'meal'],
    },
  },
  {
    name: 'create_food',
    description:
      'Create a food that is not in the catalog (restaurant dish, branded product), with your best nutrition estimate PER SERVING. Only use this after searching found nothing suitable. Returns the new food id to log.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        serving_label: { type: 'string', description: 'e.g. "plate", "bar", "burrito"' },
        serving_grams: { type: 'number', exclusiveMinimum: 0 },
        kcal: { type: 'number', minimum: 0 },
        protein_g: { type: 'number', minimum: 0 },
        carbs_g: { type: 'number', minimum: 0 },
        fat_g: { type: 'number', minimum: 0 },
        fiber_g: { type: 'number', minimum: 0 },
      },
      required: ['name', 'serving_label', 'serving_grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
    },
  },
  {
    name: 'search_exercises',
    description: "Search the user's exercise library (aerobic and weight training). Empty query lists everything.",
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'log_training',
    description:
      'Write one exercise to the diary. Aerobic: give duration_min (and distance_km if known). Weight training: give sets (reps and weight_kg, 0 for bodyweight).',
    input_schema: {
      type: 'object',
      properties: {
        exercise_id: { type: 'string' },
        duration_min: { type: 'number', exclusiveMinimum: 0 },
        distance_km: { type: 'number', minimum: 0 },
        intensity: { type: 'string', enum: ['light', 'moderate', 'vigorous'] },
        sets: {
          type: 'array',
          items: {
            type: 'object',
            properties: { reps: { type: 'number', minimum: 1 }, weight_kg: { type: 'number', minimum: 0 } },
            required: ['reps', 'weight_kg'],
          },
        },
        time: HHMM,
      },
      required: ['exercise_id'],
    },
  },
  {
    name: 'log_checkin',
    description:
      "Record the user's daily check-in when they mention sleep, mood, energy, stress or soreness. Scales are 1 (low) to 5 (high). Only include what they said; it merges with what's already logged today.",
    input_schema: {
      type: 'object',
      properties: {
        sleep_hours: { type: 'number', minimum: 0, maximum: 16 },
        sleep_quality: { type: 'integer', minimum: 1, maximum: 5 },
        mood: { type: 'integer', minimum: 1, maximum: 5 },
        energy: { type: 'integer', minimum: 1, maximum: 5 },
        stress: { type: 'integer', minimum: 1, maximum: 5 },
        soreness: { type: 'integer', minimum: 1, maximum: 5 },
        note: { type: 'string' },
      },
    },
  },
  {
    name: 'log_symptom',
    description:
      'Record a symptom the user mentions — headache, cramp, pain, fatigue, nausea, dizziness, stomach upset, cold/flu or other. One call per symptom. Severity 1 (mild) to 5 (severe); estimate from their words if not given.',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: Object.keys(SYMPTOM_KINDS) },
        severity: { type: 'integer', minimum: 1, maximum: 5 },
        body_part: { type: 'string', description: 'e.g. "left calf", "lower back" — for cramps and pain' },
        time: HHMM,
        note: { type: 'string', description: 'Short context, e.g. "during the run"' },
      },
      required: ['kind', 'severity'],
    },
  },
  {
    name: 'log_bowel_movement',
    description:
      'Record a bowel movement (poop) the user mentions, one call each. bristol = Bristol stool scale: 1 separate hard lumps, 2 lumpy sausage, 3 sausage with cracks, 4 smooth soft sausage (normal), 5 soft blobs, 6 mushy, 7 watery. If they only say it was normal, use 4; "hard"/"constipated" ≈ 2; "loose"/"diarrhoea" ≈ 6 (7 if watery).',
    input_schema: {
      type: 'object',
      properties: {
        bristol: { type: 'integer', minimum: 1, maximum: 7 },
        time: HHMM,
        note: { type: 'string', description: 'Short context, e.g. "after coffee"' },
      },
      required: ['bristol'],
    },
  },
  {
    name: 'log_habit',
    description:
      'Mark a daily habit/routine as done for the day (e.g. skincare, massage, stretching, reading, creatine). Matches an existing habit by name or creates a new one if needed. One call per habit.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short habit name, e.g. "Skincare", "Massage"' },
      },
      required: ['name'],
    },
  },
  {
    name: 'log_water',
    description: 'Add fluid / water intake in millilitres (e.g. 250 for a glass, 500 for a bottle). Set electrolytes=true if they had electrolytes/salts.',
    input_schema: {
      type: 'object',
      properties: {
        ml: { type: 'number', exclusiveMinimum: 0, maximum: 5000 },
        electrolytes: { type: 'boolean' },
      },
      required: ['ml'],
    },
  },
];

const r1 = (v: number | undefined) => (v == null ? undefined : Math.round(v * 10) / 10);

function describeFood(f: Food) {
  return {
    id: f.id,
    name: f.name,
    source: f.source,
    category: f.category,
    per_100g: { kcal: r1(f.nutrients.kcal), protein_g: r1(f.nutrients.protein), carbs_g: r1(f.nutrients.carbs), fat_g: r1(f.nutrients.fat) },
    portions: f.portions.slice(0, 8).map((p) => ({ unit: p.label, grams: p.grams })),
  };
}

export class ToolError extends Error {}

const stripAccents = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * A food-name matcher from a model-written pattern: case-insensitive, and accent-insensitive
 * ("feijao" finds "Feijão"). Length-capped and checked for nested quantifiers, which are the
 * patterns that can take exponential time; names are short, so anything else runs instantly.
 */
export function foodRegex(raw: unknown, field: string): (name: string) => boolean {
  const pattern = String(raw ?? '').trim();
  if (!pattern) throw new ToolError(`${field} is empty.`);
  if (pattern.length > 200) throw new ToolError(`${field} is too long (max 200 characters).`);
  if (/\([^)]*[+*][^)]*\)[+*{]/.test(pattern)) throw new ToolError(`${field} has a nested repetition like (a+)+ — simplify it.`);
  let exact: RegExp;
  let plain: RegExp;
  try {
    exact = new RegExp(pattern, 'i');
    plain = new RegExp(stripAccents(pattern), 'i');
  } catch (e) {
    throw new ToolError(`Invalid ${field}: ${(e as Error).message}`);
  }
  return (name) => exact.test(name) || plain.test(stripAccents(name));
}

/** Runs every phrasing, keeps each food's best score, and returns the top 10 database records. */
export function searchMany(ctx: Pick<AgentContext, 'index' | 'boost' | 'created'>, queries: string[], limit = 10): Food[] {
  const best = new Map<string, { food: Food; score: number }>();
  for (const q of queries) {
    for (const h of search(ctx.index, q, { limit, boost: ctx.boost })) {
      const prev = best.get(h.food.id);
      if (!prev || h.score > prev.score) best.set(h.food.id, h);
    }
    for (const f of ctx.created.values()) if (normalize(f.name).includes(normalize(q))) best.set(f.id, { food: f, score: 99 });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((h) => h.food);
}

type Input = Record<string, any>; // validated below

export function executeTool(name: string, input: Input, ctx: AgentContext): unknown {
  const store = useStore.getState();
  const food = (id: string) => ctx.created.get(id) ?? ctx.byId.get(id);

  switch (name) {
    case 'search_foods': {
      const queries = (Array.isArray(input.queries) ? input.queries : [input.query]).map((q: unknown) => String(q ?? '').trim()).filter(Boolean).slice(0, 4);
      if (!queries.length) throw new ToolError('Give at least one query.');
      const foods = searchMany(ctx, queries);
      foods.forEach((f) => ctx.seen?.add(f.id));
      return foods.length
        ? { matches: foods.map(describeFood) }
        : { matches: [], hint: 'Nothing in the database. Try shorter, more generic names (e.g. "beans cooked", "feijão cozido") or regex_foods.' };
    }
    case 'regex_foods': {
      const include = foodRegex(input.pattern, 'pattern');
      const exclude = input.exclude ? foodRegex(input.exclude, 'exclude') : null;
      const foods = [...ctx.created.values(), ...ctx.byId.values()];
      const hits = foods.filter((f) => include(f.name) && !exclude?.(f.name));
      hits.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
      const shown = hits.slice(0, 40);
      shown.forEach((f) => ctx.seen?.add(f.id));
      return {
        total: hits.length,
        matches: shown.map((f) => ({
          id: f.id, name: f.name, source: f.source,
          per_100g: { kcal: r1(f.nutrients.kcal), protein_g: r1(f.nutrients.protein), carbs_g: r1(f.nutrients.carbs), fat_g: r1(f.nutrients.fat) },
          portions: f.portions.slice(0, 8).map((p) => p.label),
        })),
        ...(hits.length > 40 ? { hint: `${hits.length} matches — showing the 40 shortest names. Narrow the pattern to see the rest.` } : {}),
        ...(hits.length === 0 ? { hint: 'No names match. Loosen the pattern (fewer words, use .* between them) or try the other language.' } : {}),
      };
    }
    case 'log_food': {
      const f = food(String(input.food_id));
      if (!f) throw new ToolError(`Unknown food_id "${input.food_id}". Use an id returned by search_foods or create_food.`);
      if (ctx.seen && !ctx.seen.has(f.id) && !ctx.created.has(f.id))
        throw new ToolError(`"${f.name}" was not returned by search_foods or regex_foods in this conversation. Search for it first, then log an id from the results.`);
      const unit = String(input.unit);
      if (unit !== 'g' && !f.portions.some((p) => p.label === unit))
        throw new ToolError(`Invalid unit "${unit}" for this food. Valid units: ${['g', ...f.portions.map((p) => p.label)].map((u) => `"${u}"`).join(', ')}`);
      const quantity = Number(input.quantity);
      if (!(quantity > 0)) throw new ToolError('quantity must be > 0');
      const meal = MEALS.includes(input.meal) ? (input.meal as Meal) : 'snack';
      const grams = gramsFor(f, quantity, unit);
      // guard against unit mix-ups (e.g. 200 "cups" instead of 200 g)
      const kcal = ((f.nutrients.kcal ?? 0) * grams) / 100;
      if ((grams > 1500 || kcal > 2500) && !input.confirm_large)
        throw new ToolError(`That is ${Math.round(grams)} g (${Math.round(kcal)} kcal) of ${f.name} — check quantity and unit. If it really is that much, call again with confirm_large: true.`);
      const entry: FoodEntry = {
        id: uid(), date: ctx.date, time: input.time, meal, foodId: f.id, foodName: f.name,
        quantity, unit, grams, nutrients: scaleNutrients(f.nutrients, grams), via: 'agent',
        ...(input.said ? { said: String(input.said) } : {}),
      };
      store.addFoodEntries([entry]);
      ctx.logged.push({ kind: 'food', entry });
      return { logged: true, entry_id: entry.id, food: f.name, grams: Math.round(grams), kcal: Math.round(entry.nutrients.kcal ?? 0), meal };
    }
    case 'create_food': {
      if (!ctx.allowEstimates) throw new ToolError('Estimates are turned off. Do not log this item; list it as not found in your summary.');
      const g = Number(input.serving_grams);
      if (!(g > 0)) throw new ToolError('serving_grams must be > 0');
      const k = 100 / g;
      const f: Food = {
        id: `custom:${uid()}`,
        name: String(input.name),
        category: 'Assistant estimates',
        source: 'AI estimate',
        nutrients: {
          kcal: Number(input.kcal) * k, protein: Number(input.protein_g) * k, carbs: Number(input.carbs_g) * k, fat: Number(input.fat_g) * k,
          ...(input.fiber_g != null ? { fiber: Number(input.fiber_g) * k } : {}),
        },
        portions: [{ label: String(input.serving_label || 'serving'), grams: g }],
      };
      store.saveCustomFood(f);
      ctx.created.set(f.id, f);
      return describeFood(f);
    }
    case 'search_exercises': {
      const q = normalize(String(input.query ?? '')).trim();
      const words = q.split(/\s+/).filter(Boolean);
      const list = ctx.exercises.filter((e) => {
        const hay = normalize(`${e.name} ${e.group} ${e.equipment ?? ''} ${e.kind}`);
        return words.every((w) => hay.includes(w.replace(/s$/, '')));
      });
      return list.slice(0, 15).map((e) => ({ id: e.id, name: e.name, kind: e.kind, group: e.group, distance: !!e.distance }));
    }
    case 'log_training': {
      const ex = ctx.exercises.find((e) => e.id === input.exercise_id);
      if (!ex) throw new ToolError(`Unknown exercise_id "${input.exercise_id}". Use search_exercises first.`);
      const sets = Array.isArray(input.sets) ? input.sets.map((s: Input) => ({ reps: Number(s.reps), weightKg: Number(s.weight_kg) || 0 })) : undefined;
      if (ex.kind === 'strength' && !sets?.length && !input.duration_min) throw new ToolError('Weight training needs sets (or at least duration_min).');
      if (ex.kind === 'aerobic' && !input.duration_min) throw new ToolError('Aerobic exercise needs duration_min.');
      const minutes = Number(input.duration_min) || Math.round((sets?.length ?? 0) * MINUTES_PER_SET);
      const intensity: Intensity = input.intensity in INTENSITY ? input.intensity : 'moderate';
      const distanceKm = input.distance_km != null ? Number(input.distance_km) : undefined;
      const est = estimateActivity({
        exercise: ex,
        minutes,
        weightKg: ctx.weightKg,
        intensity,
        distanceKm,
        sets: ex.kind === 'strength' ? sets : undefined,
      });
      const entry: TrainingEntry = {
        id: uid(), date: ctx.date, time: input.time, exerciseId: ex.id, exerciseName: ex.name, kind: ex.kind,
        durationMin: minutes, distanceKm, sets: ex.kind === 'strength' ? sets : undefined, kcal: est.kcal, netKcal: est.netKcal,
      };
      store.addTraining(entry);
      ctx.logged.push({ kind: 'training', entry });
      return { logged: true, entry_id: entry.id, exercise: ex.name, minutes, kcal: entry.kcal, kcal_range: `${est.low}-${est.high}`, method: est.method };
    }
    case 'log_checkin': {
      const scale = (v: unknown) => {
        if (v == null) return undefined;
        const n = Math.round(Number(v));
        if (!(n >= 1 && n <= 5)) throw new ToolError('Scales go from 1 to 5.');
        return n;
      };
      const hours = input.sleep_hours != null ? Number(input.sleep_hours) : undefined;
      if (hours != null && !(hours >= 0 && hours <= 16)) throw new ToolError('sleep_hours must be between 0 and 16.');
      const prev = store.checkIns.find((c) => c.date === ctx.date) ?? { date: ctx.date };
      const next = {
        ...prev,
        ...(hours != null && { sleepHours: Math.round(hours * 2) / 2 }),
        ...(input.sleep_quality != null && { sleepQuality: scale(input.sleep_quality) }),
        ...(input.mood != null && { mood: scale(input.mood) }),
        ...(input.energy != null && { energy: scale(input.energy) }),
        ...(input.stress != null && { stress: scale(input.stress) }),
        ...(input.soreness != null && { soreness: scale(input.soreness) }),
        ...(input.note && { note: String(input.note) }),
      };
      // remember the day's check-in as it was before this run, once, so Undo restores it exactly
      if (ctx.checkInBefore === undefined) ctx.checkInBefore = store.checkIns.find((c) => c.date === ctx.date) ?? null;
      store.saveCheckIn(next);
      ctx.logged = ctx.logged.filter((l) => l.kind !== 'checkin');
      ctx.logged.push({ kind: 'checkin', entry: { ...next, id: `checkin-${ctx.date}` }, previous: ctx.checkInBefore ?? undefined });
      return { logged: true, checkin: next };
    }
    case 'log_symptom': {
      const kind = String(input.kind) as SymptomKind;
      if (!(kind in SYMPTOM_KINDS)) throw new ToolError(`kind must be one of: ${Object.keys(SYMPTOM_KINDS).join(', ')}`);
      const severity = Math.round(Number(input.severity));
      if (!(severity >= 1 && severity <= 5)) throw new ToolError('severity goes from 1 to 5.');
      const symptom: Symptom = {
        id: uid(), date: ctx.date, kind, severity, via: 'agent',
        ...(input.time && { time: String(input.time) }),
        ...(input.body_part && { bodyPart: String(input.body_part) }),
        ...(input.note && { note: String(input.note) }),
      };
      store.saveSymptom(symptom);
      ctx.logged.push({ kind: 'symptom', entry: symptom });
      return { logged: true, symptom };
    }
    case 'log_bowel_movement': {
      const bristol = Math.round(Number(input.bristol));
      if (!(bristol >= 1 && bristol <= 7)) throw new ToolError('bristol goes from 1 to 7.');
      const entry: BowelMovement = {
        id: uid(), date: ctx.date, bristol: bristol as BristolType, via: 'agent',
        ...(input.time && { time: String(input.time) }),
        ...(input.note && { note: String(input.note) }),
      };
      store.saveBowel(entry);
      ctx.logged.push({ kind: 'bowel', entry });
      return { logged: true, bristol, description: BRISTOL[bristol as BristolType] };
    }
    case 'log_habit': {
      const raw = String(input.name ?? '').trim();
      if (!raw) throw new ToolError('Give a habit name.');
      const norm = normalize(raw);
      const habits = store.habits ?? [];
      let habit = habits.find((h) => normalize(h.name) === norm)
        ?? habits.find((h) => normalize(h.name).includes(norm) || norm.includes(normalize(h.name)));
      let created = false;
      if (!habit) {
        habit = { id: uid(), name: raw, createdAt: new Date().toISOString() };
        store.saveHabit(habit);
        created = true;
      }
      store.setHabitDone(ctx.date, habit.id, true);
      ctx.logged.push({ kind: 'habit', entry: { id: `habit-${habit.id}-${ctx.date}`, habitId: habit.id, name: habit.name, date: ctx.date, created } });
      return { logged: true, habit: habit.name, created };
    }
    case 'log_water': {
      const ml = Math.round(Number(input.ml));
      if (!(ml > 0 && ml <= 5000)) throw new ToolError('ml must be between 1 and 5000.');
      const elec = input.electrolytes === true ? true : undefined;
      store.addWater(ctx.date, ml, elec);
      const id = `water-${uid()}`;
      ctx.logged.push({ kind: 'water', entry: { id, date: ctx.date, ml, electrolytes: elec } });
      return { logged: true, ml, electrolytes: !!elec };
    }
    default:
      throw new ToolError(`Unknown tool ${name}`);
  }
}

export function systemPrompt(ctx: AgentContext, now = new Date()): string {
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const prof = useStore.getState().profile;
  const dietNote = prof && ((prof.diet && prof.diet !== 'omnivore') || prof.allergens?.length)
    ? `\n- Dietary preferences: ${prof.diet ?? 'omnivore'}${prof.allergens?.length ? `; avoid allergens: ${prof.allergens.join(', ')}` : ''}. Prefer matching variants when choosing foods.`
    : '';
  return `You are the logging assistant inside Micenae, a training and nutrition diary.
The user describes (in text or a transcribed voice note) what they ate, how they trained and/or how they feel. Record it in their diary for ${ctx.date}. The current local time is ${time}.

How to work:
- Split the description into individual foods and exercises. Log each one exactly once. Mixed items become separate foods ("coffee with milk" → coffee + milk; "arroz e feijão" → arroz + feijão), but keep named dishes whole (moqueca, lasagna, burrito).
- NEVER log a food from memory. For every food, call search_foods (one food per call; several calls in parallel are fine) with 2–4 phrasings: the user's words, then generic database names in English (USDA style: "chicken breast grilled", "rice white cooked") and/or Portuguese (TACO style: "frango peito grelhado", "arroz tipo 1 cozido").
- Choose from the returned records only. The record must be the same food AND preparation: chicken breast ≠ chicken liver, cooked ≠ raw ≠ dry/powder, whole milk ≠ milk chocolate. If unstated, assume the form normally eaten: cooked meat, fish, rice, beans and pasta; raw fruit; brewed coffee. Check that the per-100 g values make sense for the food.${dietNote}
- To compare variants, call regex_foods with a pattern on the database names (e.g. "^Feijão, .*cozido", "^Chicken, .*breast.*(grilled|roasted)", exclude "raw|dry") and choose the best record from the full list — useful when search_foods' top results are close, or to see every preparation of a food.
- If no record fits, search again with different, simpler words or a looser pattern (at most 3 searches for one food).${ctx.allowEstimates ? `
- Only when 3 searches found nothing suitable (a restaurant dish or branded product), call create_food with a careful per-serving estimate and say in the summary that it is an estimate.` : `
- If 3 searches find nothing suitable, do NOT log it and do not estimate it. List it under "Not found in the database" in your summary so the user can scan or add it.`}
- Amounts: when the user names a household measure (a cup, 2 slices, a large egg, uma concha, 2 colheres de sopa), log with the matching portion label from that record. Otherwise log in grams, converting units yourself (1 oz = 28.35 g, 1 lb = 453.6 g, ml ≈ g for drinks). If no amount is given, assume one typical portion and say so.
- In log_food, "said" is the user's own words for that item.
- Meals: ${MEALS.join(', ')}. Use the meal the user names. Otherwise infer it from the time mentioned, or from the current time (05–11 breakfast, 11–15 lunch, 18–22 dinner, otherwise snack). Set "time" when the user states one.
- For training, call search_exercises, then log_training with the details given.
- If they mention sleep, mood, energy, stress or soreness, call log_checkin (scales 1–5; "tired" ≈ energy 2, "great" ≈ 5).
- If they mention a symptom (headache, cramp, pain, nausea…), call log_symptom once per symptom. Record it; don't diagnose.
- If they mention a bowel movement (pooped, went to the toilet, fiz cocô, evacuei…), call log_bowel_movement with the Bristol type.
- If they mention completing a daily habit or self-care routine (skincare, massage, stretching, creatine, reading…), call log_habit once per habit.
- If they mention drinking water or electrolytes (a glass of water = 250 ml, a bottle = 500 ml), call log_water.
- If a tool returns an error, correct the call and retry.
- Never ask questions. Make reasonable assumptions instead.

Write everything for the user in ${replyLanguage()}. When finished, reply with a short summary: one line per logged item (amount, database food name, kcal from the tool result), then assumptions, then anything not found. No preamble.`;
}
