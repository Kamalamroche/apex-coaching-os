/* Scanning food, the way the big calorie apps do it, kept honest and free:
 * - Plate: snap the plate, tap what's on it, pick a hand-sized portion. Optional AI guesses pre-fill the taps.
 * - Food grades: Nutri-Score and how processed a pack is, straight from Open Food Facts.
 * - What fits what's left: recipes that fit the calories and protein still to eat today. Pure, tested. */

import { FOODS } from "./data/foods";
import { RECIPES, type Recipe, type RecipeTag } from "./data/recipes";
import type { Food } from "./types";
import type { Meal } from "./lifestyle";
import { dietMisses, recipeMacros } from "./mealPlans";

/* ───────────── Plate ───────────── */

export type PlateSize = "small" | "medium" | "large";
/** How much of the food's usual portion each size is. */
export const PLATE_SIZES: { key: PlateSize; label: string; factor: number }[] = [
  { key: "small", label: "Small", factor: 0.6 },
  { key: "medium", label: "Medium", factor: 1 },
  { key: "large", label: "Large", factor: 1.6 },
];

/** The parts of a plate, the hand that measures each one, and the everyday foods to pick from (ids in FOODS). */
export const PLATE_PARTS: { key: string; label: string; hand: string; foods: number[] }[] = [
  { key: "protein", label: "Protein", hand: "a palm", foods: [1, 2, 4, 6, 7, 11, 13, 14, 17, 19, 22, 23, 25, 21] },
  { key: "carbs", label: "Carbs", hand: "a cupped hand", foods: [54, 55, 57, 58, 59, 61, 62, 63, 64, 65, 47, 49, 51, 60] },
  { key: "veg", label: "Veg and fruit", hand: "a fist", foods: [81, 83, 84, 85, 86, 87, 88, 90, 92, 94, 95, 82, 80, 67] },
  { key: "extras", label: "Extras", hand: "a thumb", foods: [96, 42, 38, 40, 41, 104, 97, 30, 43] },
];

/** Whole dishes that are easier to log as one thing. */
export const PLATE_DISHES = [108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 106, 107];

export interface PlatePick { foodId: number; size: PlateSize }

const foodById = new Map(FOODS.map((f) => [f.id, f]));
const r1 = (n: number) => Math.round(n * 10) / 10;

/** "Chicken breast, cooked, 100 g" → "Chicken breast, cooked". */
const bare = (name: string) => name.replace(/,\s*(?:\d[^,]*|half[^,]*|1 [^,]*|medium|large|plain|regular)$/i, "");

export interface PlateItem { name: string; kcal: number; proteinG: number; carbsG: number; fatG: number; fibreG?: number }

/** Each pick as a food log line, named with its rough weight: "Chicken breast, cooked, about 160 g". */
export function plateItems(picks: readonly PlatePick[]): PlateItem[] {
  const out: PlateItem[] = [];
  for (const p of picks) {
    const f = foodById.get(p.foodId);
    const size = PLATE_SIZES.find((s) => s.key === p.size);
    if (!f || !size) continue;
    const k = size.factor;
    const grams = f.grams ? Math.round((f.grams * k) / 10) * 10 : null;
    const unit = /ml\b/.test(f.name) ? "ml" : "g";
    const name = grams ? `${bare(f.name)}, about ${grams} ${unit}` : `${bare(f.name)}, ${size.label.toLowerCase()}`;
    out.push({ name, kcal: Math.round(f.kcal * k), proteinG: r1(f.protein * k), carbsG: r1(f.carbs * k), fatG: r1(f.fat * k) });
  }
  return out;
}

export function plateTotals(items: readonly PlateItem[]): { kcal: number; proteinG: number; carbsG: number; fatG: number } {
  const t = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, proteinG: a.proteinG + i.proteinG, carbsG: a.carbsG + i.carbsG, fatG: a.fatG + i.fatG }), { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  return { kcal: Math.round(t.kcal), proteinG: Math.round(t.proteinG), carbsG: Math.round(t.carbsG), fatG: Math.round(t.fatG) };
}

/** Short name for a chip: "Chicken breast", "Rice, white". */
export function plateChipName(foodId: number): string {
  const f = foodById.get(foodId);
  return f ? bare(f.name).replace(/,\s*(cooked|drained|tinned, drained|boiled|baked|grilled|roast)$/i, "") : "";
}

/* AI guesses arrive as plain names and grams. Match each to the nearest everyday food and size, so the client
 * sees the same taps as when they log by hand and can change any of them before logging. */

const words = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["cooked", "with", "and", "the", "fresh", "grilled", "boiled", "baked", "roast", "fried", "plain", "medium", "large", "small", "slice", "slices", "half", "tin"].includes(w));
const stem = (w: string) => w.replace(/(es|s)$/, "");

/** The everyday food closest to a name, e.g. "grilled chicken" → Chicken breast. Null when nothing shares a word. */
export function matchFood(name: string, among: readonly number[] = FOODS.map((f) => f.id)): Food | null {
  const want = words(name).map(stem);
  if (!want.length) return null;
  let best: Food | null = null;
  let score = 0;
  for (const id of among) {
    const f = foodById.get(id);
    if (!f) continue;
    const have = words(f.name).map(stem);
    const hit = want.filter((w) => have.includes(w)).length;
    // The food's main word has to be in the guess ("sauce" alone mustn't pick sardines in tomato sauce).
    if (!(have[0] && want.includes(have[0])) && hit < 2) continue;
    // Prefer more shared words, then the first word matching (the main food), then plainer foods.
    const s = hit * 10 + (have[0] === want[0] ? 3 : 0) + (have[0] && want.includes(have[0]) ? 2 : 0) - have.length * 0.1;
    if (hit > 0 && s > score) { score = s; best = f; }
  }
  return best;
}

/** The size whose weight is closest to the guessed grams. */
export function sizeForGrams(f: Food, grams: number | null | undefined): PlateSize {
  if (!f.grams || !grams || !(grams > 0)) return "medium";
  const k = grams / f.grams;
  return PLATE_SIZES.reduce((a, s) => (Math.abs(s.factor - k) < Math.abs(a.factor - k) ? s : a)).key;
}

/** AI guesses → picks on the plate. Anything it can't match is returned by name, for the client to add by hand. */
export function picksFromGuess(guess: readonly { name: string; grams?: number | null }[]): { picks: PlatePick[]; unmatched: string[] } {
  const picks: PlatePick[] = [];
  const unmatched: string[] = [];
  for (const g of guess.slice(0, 8)) {
    const f = matchFood(g.name);
    if (!f) { unmatched.push(g.name); continue; }
    if (picks.some((p) => p.foodId === f.id)) continue;
    picks.push({ foodId: f.id, size: sizeForGrams(f, g.grams) });
  }
  return { picks, unmatched };
}

/* ───────────── Food grades ───────────── */

export type NutriGrade = "a" | "b" | "c" | "d" | "e";

/** Nutri-Score from the pack, or null when Open Food Facts doesn't have one. */
export function nutriGrade(v: unknown): NutriGrade | null {
  const g = typeof v === "string" ? v.trim().toLowerCase() : "";
  return g === "a" || g === "b" || g === "c" || g === "d" || g === "e" ? g : null;
}

/** NOVA group 1-4: how processed the food is. */
export function novaGroup(v: unknown): 1 | 2 | 3 | 4 | null {
  const n = typeof v === "string" ? Number(v) : v;
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : null;
}

export const NOVA_LABEL: Record<1 | 2 | 3 | 4, string> = { 1: "Unprocessed", 2: "Kitchen staple", 3: "Processed", 4: "Ultra-processed" };

/** One line about the grade for the client, e.g. "Nutri-Score B: a good everyday choice." */
export function gradeLine(grade: NutriGrade | null | undefined, nova: number | null | undefined): string | null {
  const g = grade ? { a: "a great everyday choice", b: "a good everyday choice", c: "fine in moderation", d: "best as a treat", e: "best as an occasional treat" }[grade] : null;
  const n = nova === 4 ? "Ultra-processed, so it may fill you up less." : null;
  if (!g && !n) return null;
  return [g ? `Nutri-Score ${grade!.toUpperCase()}: ${g}.` : null, n].filter(Boolean).join(" ");
}

/* ───────────── What fits what's left ───────────── */

export interface FitPick { recipe: Recipe; kcal: number; proteinG: number }

/**
 * Up to `n` recipes for the meal that fit the calories left today and help most with protein.
 * Only recipes that fit the client's diet. Empty when there's too little left to suggest a meal.
 */
export function fitsWhatsLeft(left: { kcal: number; proteinG: number }, meal: Meal, opts: { diet?: readonly RecipeTag[]; coach?: Recipe[]; n?: number; avoid?: readonly string[] } = {}): FitPick[] {
  if (left.kcal < 150) return [];
  const pool = [...(opts.coach ?? []), ...RECIPES].filter((r) => (meal === "snack" ? r.meal === "snack" : r.meal === meal || r.meal === "lunch" || r.meal === "dinner") && !dietMisses(r, opts.diet ?? []).length && !(opts.avoid ?? []).includes(r.id));
  const scored = pool.map((r) => {
    const m = recipeMacros(r);
    if (m.kcal > left.kcal * 1.05 || m.kcal < Math.min(left.kcal * 0.3, 250)) return null;
    // Protein still needed counts most; then using the calories well without going over.
    const protein = left.proteinG > 0 ? Math.min(m.proteinG, left.proteinG) / left.proteinG : 0;
    const fill = m.kcal / left.kcal;
    const mealMatch = r.meal === meal ? 0.15 : 0;
    return { recipe: r, kcal: m.kcal, proteinG: m.proteinG, s: protein * 0.6 + fill * 0.25 + mealMatch };
  }).filter((x): x is FitPick & { s: number } => !!x);
  scored.sort((a, b) => b.s - a.s || a.recipe.name.localeCompare(b.recipe.name));
  return scored.slice(0, opts.n ?? 3).map(({ recipe, kcal, proteinG }) => ({ recipe, kcal, proteinG }));
}
