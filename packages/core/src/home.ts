import { DEFAULT_WATER_GOAL_ML, dayTotals, habitsOn, isDone, waterGoalMl, waterOn } from "./lifestyle";
import type { RingInput } from "./rings";

/* The client home ("Today") bento: water, food, habits and the week's streak, in one pure summary the cards draw from. */

export type HomeLevel = "low" | "mid" | "high" | "done";

export interface HomeDay {
  water: { ml: number; goal: number; pct: number; level: HomeLevel };
  /** null when the client logs no food and has no targets: the card then just invites a first log. */
  fuel: { kcal: number; kcalTarget: number | null; proteinG: number; proteinTarget: number | null; pct: number; meals: number; level: HomeLevel } | null;
  habits: { done: number; due: number; pct: number; level: HomeLevel };
}

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** How full a card looks: under a third is low (red), under two thirds mid (amber), then high (green), done at 100%. */
export function homeLevel(pct: number): HomeLevel {
  const p = clamp(pct);
  if (p >= 0.999) return "done";
  if (p >= 2 / 3) return "high";
  if (p >= 1 / 3) return "mid";
  return "low";
}

export function homeDay(i: Pick<RingInput, "habits" | "ticks" | "water" | "food" | "targets">, day: string): HomeDay {
  const waterHabit = habitsOn(i.habits, day).find((h) => h.kind === "water");
  const goal = waterHabit ? waterGoalMl(waterHabit.title) : DEFAULT_WATER_GOAL_ML;
  const ml = waterOn(i.water, day);
  const wp = clamp(ml / goal);

  const eaten = i.food.filter((f) => f.day === day);
  const t = dayTotals(i.food, day);
  const meals = new Set(eaten.map((f) => f.meal)).size;
  let fuel: HomeDay["fuel"] = null;
  if (i.targets || i.food.length) {
    const kcalTarget = i.targets?.kcal || null;
    const proteinTarget = i.targets?.proteinG || null;
    // Protein leads when the coach set it (it's what trainers chase); then calories; then meals out of three.
    const pct = clamp(proteinTarget ? t.proteinG / proteinTarget : kcalTarget ? t.kcal / kcalTarget : meals / 3);
    fuel = { kcal: Math.round(t.kcal), kcalTarget, proteinG: Math.round(t.proteinG), proteinTarget, pct, meals, level: homeLevel(pct) };
  }

  const due = habitsOn(i.habits, day);
  const done = due.filter((h) => isDone(i.ticks, h.id, day)).length;
  const hp = due.length ? done / due.length : 0;

  return {
    water: { ml, goal, pct: wp, level: homeLevel(wp) },
    fuel,
    habits: { done, due: due.length, pct: hp, level: homeLevel(hp) },
  };
}

/** "Good morning" until noon, "Good afternoon" until six, then "Good evening". */
export function greeting(hour: number): string {
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}
