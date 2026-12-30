/* Meal plan generator: the coach sets the targets, APEX fills each plan day from the recipes so the day lands
   close to the calories and protein, inside the client's diet and away from foods in their notes.
   It is an AI suggestion: the coach checks it, swaps any meal, then sends it. Pure, tested. */

import { dietMisses, newPlanDay, notesClash, planDayTotals, planItemFromRecipe, recipeMacros, RECIPES, type MealPlan, type PlanDay, type Recipe, type RecipeTag } from "./mealPlans";
import { MEALS, type DayTargets, type Meal } from "./lifestyle";

/** Share of the day's calories each meal aims for. */
export const MEAL_SHARE: Record<Meal, number> = { breakfast: 0.25, lunch: 0.3, dinner: 0.33, snack: 0.12 };

/** Servings go up and down in half steps, between half a serving and three. */
const STEP = 0.5;
const MIN_FACTOR = 0.5;
const MAX_FACTOR = 3;

export interface GenOptions {
  /** Training-day targets (or every day when there are no rest-day targets). */
  targets: DayTargets;
  /** Rest-day targets, when the coach set them. */
  restDay?: DayTargets | null;
  diet?: readonly RecipeTag[];
  /** Allergy and food notes from the questionnaire. */
  notes?: string;
  /** How many plan days: 2 = a training day and a rest day, up to 4 for more variety. */
  days?: number;
  /** The coach's own recipes, used alongside the APEX library. */
  coach?: Recipe[];
  /** Changes which recipes come first, so "Try another" gives a different plan. */
  seed?: number;
}

export interface DayFit {
  dayId: string;
  kcal: number;
  proteinG: number;
  target: DayTargets;
  /** Calories within 5% and protein within 10% of the target. */
  onTarget: boolean;
}

export interface GeneratedPlan {
  plan: MealPlan;
  fits: DayFit[];
  /** Meals with no recipe that fits the diet and notes, so the coach knows to add something. */
  gaps: { dayId: string; meal: Meal }[];
}

/** Recipes the client can have for this meal: inside the diet and with nothing from their notes. */
export function safeRecipes(meal: Meal, diet: readonly RecipeTag[] = [], notes = "", coach: Recipe[] = []): Recipe[] {
  return [...coach, ...RECIPES].filter((r) => r.meal === meal && dietMisses(r, diet).length === 0 && notesClash(r, notes).length === 0);
}

const clampFactor = (f: number) => Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, Math.round(f / STEP) * STEP));

/** Servings of the recipe that land nearest the calories for this meal. */
export function servingsFor(r: Recipe, kcal: number): number {
  const per = recipeMacros(r).kcal;
  return per > 0 ? clampFactor(kcal / per) : 1;
}


/** A small, repeatable shuffle so the same seed always gives the same plan. */
function seeded(list: Recipe[], seed: number): Recipe[] {
  let x = (seed * 2654435761) >>> 0 || 1;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  return list.map((r) => ({ r, k: rand() })).sort((a, b) => a.k - b.k).map((o) => o.r);
}

/** How far a day is from its target: calories count most, then protein (short counts more than over), then carbs and fat. */
function miss(day: PlanDay, t: DayTargets): number {
  const m = planDayTotals(day);
  const rel = (v: number, goal: number) => (v - goal) / Math.max(goal, 1);
  const p = rel(m.proteinG, t.proteinG);
  return Math.abs(rel(m.kcal, t.kcal)) + (p < 0 ? 0.8 * -p : 0.35 * p) + 0.15 * Math.abs(rel(m.carbsG, t.carbsG)) + 0.15 * Math.abs(rel(m.fatG, t.fatG));
}

/** The target scaled to part of the day, for judging a day that is only partly filled. */
const share = (t: DayTargets, f: number): DayTargets => ({ kcal: t.kcal * f, proteinG: t.proteinG * f, carbsG: t.carbsG * f, fatG: t.fatG * f });

/** Nudges servings half a step at a time while that brings the day closer to target. */
export function tuneDay(day: PlanDay, t: DayTargets, coach: Recipe[] = []): PlanDay {
  let best = day;
  for (let round = 0; round < 12; round++) {
    let next: PlanDay | null = null;
    let nextMiss = miss(best, t);
    for (const { key } of MEALS) {
      best.meals[key].forEach((item, i) => {
        if (!item.recipeId) return;
        const r = [...coach, ...RECIPES].find((x) => x.id === item.recipeId);
        if (!r) return;
        for (const dir of [STEP, -STEP]) {
          const f = item.factor + dir;
          if (f < MIN_FACTOR || f > MAX_FACTOR) continue;
          const meals = { ...best.meals, [key]: best.meals[key].map((x, j) => (j === i ? { ...planItemFromRecipe(r, f), id: x.id } : x)) };
          const cand = { ...best, meals };
          const m = miss(cand, t);
          if (m < nextMiss - 0.002) { next = cand; nextMiss = m; }
        }
      });
    }
    if (!next) break;
    best = next;
  }
  return best;
}

/** The day's fit against its target. */
export function dayFit(day: PlanDay, t: DayTargets): DayFit {
  const m = planDayTotals(day);
  return {
    dayId: day.id, kcal: Math.round(m.kcal), proteinG: Math.round(m.proteinG), target: t,
    onTarget: Math.abs(m.kcal - t.kcal) <= t.kcal * 0.05 && m.proteinG >= t.proteinG * 0.9,
  };
}

/** Builds a whole plan: each day gets its own recipes where the library has enough, servings scaled to the targets. */
export function generateMealPlan(o: GenOptions, now = new Date()): GeneratedPlan {
  const diet = o.diet ?? [];
  const notes = o.notes ?? "";
  const coach = o.coach ?? [];
  const seed = o.seed ?? 1;
  const count = Math.min(4, Math.max(1, o.days ?? 2));
  const pools = Object.fromEntries(MEALS.map(({ key }) => [key, seeded(safeRecipes(key, diet, notes, coach), seed + key.length)])) as Record<Meal, Recipe[]>;
  const gaps: GeneratedPlan["gaps"] = [];
  const fits: DayFit[] = [];
  const days: PlanDay[] = [];
  for (let n = 0; n < count; n++) {
    const base = newPlanDay(n);
    const rest = n === 1 && !!o.restDay;
    const t = rest ? o.restDay! : o.targets;
    const day: PlanDay = { ...base, id: `${base.id}-g${seed}`, name: count === 1 ? "Every day" : n === 0 ? "Training day" : n === 1 ? (o.restDay ? "Rest day" : "Day 2") : `Day ${n + 1}` };
    for (const { key } of MEALS) {
      const pool = pools[key];
      if (!pool.length) { gaps.push({ dayId: day.id, meal: key }); continue; }
      // Each day starts further along the shuffled list, so days differ; of the next few, take the one that fits best.
      const window = Array.from({ length: Math.min(5, pool.length) }, (_, i) => pool[(n * 2 + i) % pool.length]!);
      const sofar = MEALS.slice(0, MEALS.findIndex((m) => m.key === key) + 1).reduce((a, m) => a + MEAL_SHARE[m.key], 0);
      let best: { item: PlanDay["meals"][Meal][number]; m: number } | null = null;
      for (const r of window) {
        const item = { ...planItemFromRecipe(r, servingsFor(r, t.kcal * MEAL_SHARE[key])), id: `${day.id}-${key}` };
        const m = miss({ ...day, meals: { ...day.meals, [key]: [item] } }, share(t, sofar));
        if (!best || m < best.m) best = { item, m };
      }
      day.meals[key] = [best!.item];
    }
    const tuned = tuneDay(day, t, coach);
    days.push(tuned);
    fits.push(dayFit(tuned, t));
  }
  return { plan: { days, note: "", updatedAt: now.toISOString() }, fits, gaps };
}

/** Swaps one meal for the next recipe that fits, keeping the day on target. Null when there's no other recipe. */
export function swapMeal(day: PlanDay, meal: Meal, t: DayTargets, o: Pick<GenOptions, "diet" | "notes" | "coach"> = {}): PlanDay | null {
  const pool = safeRecipes(meal, o.diet ?? [], o.notes ?? "", o.coach ?? []);
  const used = new Set(day.meals[meal].map((i) => i.recipeId));
  if (!pool.length) return null;
  const at = pool.findIndex((r) => used.has(r.id));
  const next = pool.slice(at + 1).concat(pool.slice(0, at + 1)).find((r) => !used.has(r.id));
  if (!next) return null;
  const others = planDayTotals({ ...day, meals: { ...day.meals, [meal]: [] } });
  const item = { ...planItemFromRecipe(next, servingsFor(next, Math.max(t.kcal - others.kcal, t.kcal * MEAL_SHARE[meal] * 0.5))), id: `${day.id}-${meal}-${next.id}` };
  return tuneDay({ ...day, meals: { ...day.meals, [meal]: [item] } }, t, o.coach ?? []);
}
