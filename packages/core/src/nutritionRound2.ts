/* Nutrition, round 2. All three are set or shown by the trainer's rules, never by the client around them:
 * - Eating window: the coach sets the hours a client eats in; the client sees a live timer.
 * - Coach foods: foods the coach adds (gym café, their own snacks), first in the client's food search.
 * - Finish my day: the client closes the day and sees how it went against the coach's targets. Pure, tested. */

import type { Food } from "./types";

/* ───────────── Eating window ───────────── */

/** Hours the client eats in, as "HH:MM". End before start means the window runs past midnight. */
export interface EatingWindow { start: string; end: string }

export const WINDOW_PRESETS: { label: string; hint: string; w: EatingWindow }[] = [
  { label: "12:12", hint: "8:00 to 20:00", w: { start: "08:00", end: "20:00" } },
  { label: "14:10", hint: "9:00 to 19:00", w: { start: "09:00", end: "19:00" } },
  { label: "16:8", hint: "12:00 to 20:00", w: { start: "12:00", end: "20:00" } },
];

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const mins = (t: string) => { const m = HHMM.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

/** Length of the window in minutes. */
export function windowLength(w: EatingWindow): number {
  const a = mins(w.start), b = mins(w.end);
  return ((b - a) % 1440 + 1440) % 1440;
}

/** What's wrong with a window, in words for the coach, or null when it can be saved. */
export function windowProblem(w: EatingWindow): string | null {
  if (!HHMM.test(w.start) || !HHMM.test(w.end)) return "Use times like 12:00 and 20:00.";
  const len = windowLength(w);
  if (len < 4 * 60) return "Keep the window at least 4 hours.";
  if (len > 16 * 60) return "A window over 16 hours is barely a window. Leave it off instead.";
  return null;
}

/** "16:8" for a 8-hour window. */
export function windowRatio(w: EatingWindow): string {
  const h = Math.round(windowLength(w) / 60);
  return `${24 - h}:${h}`;
}

export interface WindowState {
  open: boolean;
  /** Minutes until it closes (open) or opens (closed). */
  minutesLeft: number;
  /** How far through the current phase, 0 to 1: the eating window when open, the fast when closed. */
  progress: number;
  /** "Eating window open · closes in 3 h 20 min". */
  line: string;
}

const dur = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`; };

/** Where the client is right now: inside the window or fasting, and how long until that changes. */
export function windowState(w: EatingWindow, now: Date): WindowState {
  const t = now.getHours() * 60 + now.getMinutes();
  const a = mins(w.start), len = windowLength(w);
  const into = ((t - a) % 1440 + 1440) % 1440;
  if (into < len) {
    const left = len - into;
    return { open: true, minutesLeft: left, progress: into / len, line: `Eating window open · closes in ${dur(left)}` };
  }
  const fast = 1440 - len;
  const left = 1440 - into;
  return { open: false, minutesLeft: left, progress: (into - len) / fast, line: `Fasting · window opens in ${dur(left)}` };
}

/** Database shape: a jsonb column on nutrition_targets. Anything malformed reads as no window. */
export function windowFromJson(v: unknown): EatingWindow | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const w = { start: String(o.start ?? ""), end: String(o.end ?? "") };
  return windowProblem(w) ? null : w;
}

/* ───────────── Coach foods ───────────── */

/** A food the coach added for their clients. Values are per portion, like every food in APEX. */
export interface CoachFood extends Food { uid: string; byCoach: true }

export interface CoachFoodRow { id: string; coach_id: string; food: Omit<Food, "id">; updated_at?: string }

/** Stable negative number id from the row's uuid, kept clear of built-in foods and scanned barcodes. */
export function coachFoodId(uid: string): number {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return -(2_000_000_000 + (h % 100_000_000));
}

export function coachFoodProblem(f: Pick<Food, "name" | "kcal" | "protein" | "carbs" | "fat"> & { grams?: number }): string | null {
  if (!f.name.trim()) return "Give the food a name.";
  if (f.name.trim().length > 70) return "Keep the name under 70 characters.";
  const n = [f.kcal, f.protein, f.carbs, f.fat];
  if (n.some((v) => !Number.isFinite(v) || v < 0)) return "Check the numbers: none can be blank or below zero.";
  if (f.kcal > 3000) return "That's over 3,000 kcal for one portion. Check the calories.";
  if (f.grams !== undefined && !(f.grams > 0 && f.grams <= 2000)) return "Check the portion weight.";
  return null;
}

export function toCoachFoodRow(f: CoachFood, coachId: string): CoachFoodRow {
  const { id: _id, uid, byCoach: _b, ...rest } = f;
  return { id: uid, coach_id: coachId, food: { ...rest, name: rest.name.trim().slice(0, 70), group: "Your coach" } };
}

export function fromCoachFoodRow(r: CoachFoodRow): CoachFood {
  const x = (r.food ?? {}) as Partial<Food>;
  const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0);
  const f: CoachFood = { id: coachFoodId(r.id), uid: r.id, byCoach: true, name: String(x.name ?? "Food"), kcal: n(x.kcal), protein: n(x.protein), carbs: n(x.carbs), fat: n(x.fat), group: "Your coach" };
  if (x.grams) f.grams = n(x.grams);
  if (x.fibre !== undefined) f.fibre = n(x.fibre);
  if (x.sugar !== undefined) f.sugar = n(x.sugar);
  if (x.salt !== undefined) f.salt = n(x.salt);
  return f;
}

/** A coach food from a scanned or read food (barcode or label), ready to name and save. */
export function coachFoodFrom(f: Food, uid: string): CoachFood {
  const { id: _id, group: _g, grade: _gr, nova: _n, ...rest } = f;
  return { ...rest, id: coachFoodId(uid), uid, byCoach: true, group: "Your coach" };
}

/* ───────────── Finish my day ───────────── */

export interface DaySummary {
  kcal: number;
  target: number | null;
  /** Eaten minus target. */
  diff: number | null;
  band: "on" | "under" | "over" | "none";
  proteinG: number;
  proteinTarget: number | null;
  proteinHit: boolean;
  foods: number;
  /** One line for the client, e.g. "On target: 1,860 of 1,900 kcal, and protein hit." */
  line: string;
}

/** How the day went against the coach's targets. Within 10% counts as on target. */
export function daySummary(food: readonly { day: string; kcal: number; proteinG: number }[], day: string, t: { kcal: number; proteinG: number } | null): DaySummary {
  const list = food.filter((f) => f.day === day);
  const kcal = Math.round(list.reduce((a, f) => a + f.kcal, 0));
  const proteinG = Math.round(list.reduce((a, f) => a + f.proteinG, 0));
  const fmt = (n: number) => n.toLocaleString("en-GB");
  if (!t || !t.kcal) return { kcal, target: null, diff: null, band: "none", proteinG, proteinTarget: null, proteinHit: false, foods: list.length, line: `${fmt(kcal)} kcal and ${proteinG} g protein logged.` };
  const diff = kcal - t.kcal;
  const band = Math.abs(diff) <= t.kcal * 0.1 ? "on" : diff < 0 ? "under" : "over";
  const proteinHit = t.proteinG > 0 && proteinG >= t.proteinG * 0.95;
  const head = band === "on" ? "On target" : band === "under" ? `${fmt(-diff)} kcal under` : `${fmt(diff)} kcal over`;
  const prot = t.proteinG > 0 ? (proteinHit ? ", and protein hit" : `, protein ${proteinG} of ${t.proteinG} g`) : "";
  return { kcal, target: t.kcal, diff, band, proteinG, proteinTarget: t.proteinG || null, proteinHit, foods: list.length, line: `${head}: ${fmt(kcal)} of ${fmt(t.kcal)} kcal${prot}.` };
}
