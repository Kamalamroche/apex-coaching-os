import type { Food } from "./types";
import { macroSplit } from "./lifestyle";

/**
 * The food finder behind Add food, set out the way the big calorie apps do it:
 * one list of rows from every source, quick filters (high protein, lighter, low carb) and a sort.
 */

export type FinderSource = "apex" | "coach" | "shop" | "recent" | "mine";
export type FinderFilter = "protein" | "light" | "lowcarb";
export type FinderSort = "match" | "protein" | "kcal";

export interface FinderRow {
  /** Unique within one list. */
  key: string;
  /** Name without the serving, e.g. "Chicken breast, cooked". */
  name: string;
  /** The serving the numbers are for, e.g. "100 g", when the name carries one. */
  serving: string | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: FinderSource;
  grade: Food["grade"] | null;
  /** The food behind the row, when it came from a food list (so the amount can be changed). */
  food: Food | null;
}

/** "Chicken breast, cooked, 100 g" → name "Chicken breast, cooked", serving "100 g". */
export function splitServing(full: string): { name: string; serving: string | null } {
  const m = full.match(/^(.*\S),\s*((?:about\s+)?\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|oz)\b.*)$/i)
    ?? full.match(/^(.*\S)\s+[×x]\s*(\d+(?:\.\d+)?)$/);
  if (!m) return { name: full, serving: null };
  return { name: m[1]!, serving: /^\d+(?:\.\d+)?$/.test(m[2]!) ? `× ${m[2]}` : m[2]! };
}

export function rowFromFood(f: Food, source: FinderSource): FinderRow {
  const s = splitServing(f.name);
  return {
    key: `${source}-${f.id}`, name: s.name, serving: s.serving ?? (f.grams ? `${f.grams} g` : null),
    kcal: f.kcal, proteinG: f.protein, carbsG: f.carbs, fatG: f.fat, source, grade: f.grade ?? null, food: f,
  };
}

export function rowFromEntry(e: { name: string; kcal: number; proteinG: number; carbsG: number; fatG: number }, source: FinderSource, i = 0): FinderRow {
  const s = splitServing(e.name);
  return { key: `${source}-${i}-${e.name}`, name: s.name, serving: s.serving, kcal: e.kcal, proteinG: e.proteinG, carbsG: e.carbsG, fatG: e.fatG, source, grade: null, food: null };
}

export const FINDER_FILTERS: { key: FinderFilter; label: string; test: (r: FinderRow) => boolean }[] = [
  // At least 30% of the calories from protein, and a useful amount of it.
  { key: "protein", label: "High protein", test: (r) => r.proteinG >= 10 && r.proteinG * 4 >= r.kcal * 0.3 },
  { key: "light", label: "Under 250 kcal", test: (r) => r.kcal <= 250 },
  { key: "lowcarb", label: "Low carb", test: (r) => r.carbsG <= 10 },
];

export const FINDER_SORTS: { key: FinderSort; label: string }[] = [
  { key: "match", label: "Best match" },
  { key: "protein", label: "Most protein" },
  { key: "kcal", label: "Fewest kcal" },
];

/** Keep rows that pass every chosen filter, then sort. "Best match" keeps the order they came in. */
export function applyFinder(rows: FinderRow[], filters: FinderFilter[], sort: FinderSort = "match"): FinderRow[] {
  const tests = FINDER_FILTERS.filter((f) => filters.includes(f.key)).map((f) => f.test);
  const kept = rows.filter((r) => tests.every((t) => t(r)));
  if (sort === "protein") return [...kept].sort((a, b) => b.proteinG - a.proteinG || a.kcal - b.kcal);
  if (sort === "kcal") return [...kept].sort((a, b) => a.kcal - b.kcal || b.proteinG - a.proteinG);
  return kept;
}

/** The same food from two sources shows once: the coach's first, then APEX, then shop products. */
export function dedupeRows(rows: FinderRow[]): FinderRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.name.toLowerCase()}|${r.serving ?? ""}|${Math.round(r.kcal)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Widths for the thin protein / carbs / fat stripe on each row, in percent of calories. */
export function macroStripe(r: { proteinG: number; carbsG: number; fatG: number }): { protein: number; carbs: number; fat: number } {
  return macroSplit(r) ?? { protein: 0, carbs: 0, fat: 0 };
}

/** What the client has added in this sitting, for the "3 added · 540 kcal" bar. */
export function trayLine(items: { kcal: number; proteinG: number }[], mealLabel: string): string {
  if (!items.length) return "";
  const kcal = Math.round(items.reduce((a, i) => a + i.kcal, 0));
  const p = Math.round(items.reduce((a, i) => a + i.proteinG, 0));
  return `${items.length} added to ${mealLabel.toLowerCase()} · ${kcal.toLocaleString("en-GB")} kcal · ${p} g protein`;
}
