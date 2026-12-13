/* "Progress it": the coach types a change for a whole workout in plain words, such as
     "increase sets by 1, reps by 2", "add 2.5 kg to everything", "10% lighter on squats",
     "rest 90s", "RPE 8", "one less set on the accessories"
   and gets every exercise changed in one go. Rule-based, so it works offline and is free.
   Nothing is saved until the coach accepts the diff. Pure, so it is unit tested. */

import { exerciseById } from "./library";
import type { Workout, WorkoutItem } from "./types";

export type CommandField = "sets" | "reps" | "kg" | "rest" | "rpe";

export interface CommandOp {
  field: CommandField;
  /** "by" adds the amount (it can be negative), "to" sets it, "pct" changes by a percentage. */
  mode: "by" | "to" | "pct";
  amount: number;
  /** Lower-case words naming the exercises to change; absent = every exercise. */
  only?: string;
}

export interface WorkoutCommand {
  ops: CommandOp[];
  /** One plain line per change, for the coach to read before accepting. */
  summary: string[];
  /** Parts of the text that were not understood, so nothing is silently ignored. */
  unknown: string[];
}

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, half: 0.5 };
const num = (s: string): number => (s in WORDS ? WORDS[s]! : Number(s.replace(",", ".")));
const N = "(?<![\\w.])(\\d+(?:[.,]\\d+)?|(?:a|an|one|two|three|four|five|six|ten)(?![a-z]))";

const FIELD_WORDS: [CommandField, RegExp][] = [
  ["sets", /\bsets?\b|\brounds?\b/],
  ["reps", /\breps?\b|\brepetitions?\b/],
  ["kg", /\bkg\b|\bkilos?\b|\bweights?\b|\bload\b|\bheavier\b|\blighter\b|\blb?s?\b/],
  ["rest", /\brest\b|\bbreaks?\b/],
  ["rpe", /\brpe\b|\beffort\b|\bintensity\b/],
];

const UP = /\b(increase|add|more|raise|up|bump|plus|heavier|longer)\b|\+\s?\d/;
const DOWN = /\b(decrease|reduce|remove|less|fewer|drop|lower|down|minus|lighter|shorter|cut)\b|(^|\s)-\s?\d/;

function fieldOf(part: string): CommandField | null {
  for (const [f, re] of FIELD_WORDS) if (re.test(part)) return f;
  if (/\d\s*(s|sec|secs|seconds?|min|mins|minutes?)\b/.test(part)) return "rest";
  return null;
}

/** Reads one clause ("increase sets by 1"). Null when it can't be read. */
function readClause(raw: string, only: string | undefined, carry: { dir: 1 | -1 | 0 }): CommandOp | null {
  const part = raw.trim();
  const field = fieldOf(part);
  if (!field) return null;
  const pct = new RegExp(`${N}\\s*(%|percent)`).exec(part);
  const to = new RegExp(`\\b(to|at|=)\\s*${N}`).exec(part);
  const by = new RegExp(`${N}`).exec(part);
  const dir: 1 | -1 | 0 = DOWN.test(part) ? -1 : UP.test(part) ? 1 : carry.dir;
  if (dir !== 0) carry.dir = dir;
  let amount = by ? num(by[1]!) : 1;
  if (field === "rest" && by) {
    const mins = new RegExp(`${N}\\s*(min|mins|minutes?)\\b`).exec(part);
    if (mins) amount = num(mins[1]!) * 60;
  }
  if (field === "kg" && /\blbs?\b|\bpounds?\b/.test(part)) amount = Math.round(amount * 0.4536 * 4) / 4;
  if (!Number.isFinite(amount)) return null;
  if (pct) return { field, mode: "pct", amount: (dir === -1 ? -1 : 1) * num(pct[1]!), ...(only ? { only } : {}) };
  if (to && dir === 0) {
    let v = num(to[2]!);
    const mins = new RegExp(`\\b(to|at|=)\\s*${N}\\s*(min|mins|minutes?)\\b`).exec(part);
    if (field === "rest" && mins) v = num(mins[2]!) * 60;
    return { field, mode: "to", amount: v, ...(only ? { only } : {}) };
  }
  // "rest 90s", "RPE 8": a bare number with no direction sets the value.
  if (dir === 0 && by && (field === "rest" || field === "rpe")) return { field, mode: "to", amount, ...(only ? { only } : {}) };
  if (dir === 0 && !by) return null;
  return { field, mode: "by", amount: (dir === 0 ? 1 : dir) * amount, ...(only ? { only } : {}) };
}

/** Splits off "on squats" / "for the bench press" / "to everything" at the end of the text. */
function scopeOf(text: string): { body: string; only?: string } {
  const m = /\s(?:on|for|to)\s+(?:the\s+|all\s+(?:the\s+)?)?([a-z][a-z\s-]+)$/.exec(text);
  if (!m) return { body: text };
  const target = m[1]!.trim();
  if (/^(every(thing| exercise)?|all|each|the workout|workout|exercises?)$/.test(target) || /\b(sets?|reps?|kg|rest|rpe)\b/.test(target)) {
    return { body: text.slice(0, m.index) };
  }
  return { body: text.slice(0, m.index), only: target.replace(/s$/, "") };
}

/** Reads the coach's words into changes. Always returns a result; check `ops` and `unknown`. */
export function parseWorkoutCommand(text: string): WorkoutCommand {
  const clean = text.toLowerCase().replace(/[“”"]/g, "").trim();
  const ops: CommandOp[] = [];
  const unknown: string[] = [];
  for (const sentence of clean.split(/;|\n|\.(?!\d)/).map((s) => s.trim()).filter(Boolean)) {
    const { body, only } = scopeOf(sentence);
    const carry = { dir: 0 as 1 | -1 | 0 };
    for (const clause of body.split(/,|\band\b|&/).map((s) => s.trim()).filter(Boolean)) {
      const op = readClause(clause, only, carry);
      if (op) ops.push(op); else unknown.push(clause);
    }
  }
  return { ops, summary: ops.map(describeOp), unknown };
}

const UNIT: Record<CommandField, string> = { sets: "set", reps: "rep", kg: "kg", rest: "s rest", rpe: "RPE" };
export function describeOp(op: CommandOp): string {
  const where = op.only ? ` on ${op.only}` : " on every exercise";
  if (op.mode === "pct") return `${op.field === "kg" ? "Weight" : op.field[0]!.toUpperCase() + op.field.slice(1)} ${op.amount > 0 ? "+" : ""}${op.amount}%${where}`;
  if (op.mode === "to") return op.field === "rpe" ? `RPE ${op.amount}${where}` : op.field === "rest" ? `Rest ${op.amount} s${where}` : `${op.field[0]!.toUpperCase() + op.field.slice(1)} set to ${op.amount}${where}`;
  const sign = op.amount > 0 ? "+" : "−";
  const n = Math.abs(op.amount);
  if (op.field === "kg") return `${sign}${n} kg${where}`;
  if (op.field === "rest") return `${sign}${n} s rest${where}`;
  if (op.field === "rpe") return `RPE ${sign}${n}${where}`;
  return `${sign}${n} ${UNIT[op.field]}${n === 1 ? "" : "s"}${where}`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const roundKg = (kg: number) => Math.max(0, Math.round(kg * 2) / 2);

/** "8" → "10", "8-10" → "10-12", "40s" stays (a hold changes with "seconds", not reps). */
function changeReps(reps: string, op: CommandOp): string {
  if (/^\s*\d+\s*s\s*$/i.test(reps) || /amrap|max/i.test(reps)) return reps;
  const nums = reps.match(/\d+/g);
  if (!nums) return reps;
  const f = (n: number) => clamp(Math.round(op.mode === "to" ? op.amount : op.mode === "pct" ? n * (1 + op.amount / 100) : n + op.amount), 1, 100);
  if (op.mode === "to") return String(f(0));
  return reps.replace(/\d+/g, (d) => String(f(Number(d))));
}

function changeKg(kg: number, op: CommandOp): number {
  if (op.mode === "to") return roundKg(op.amount);
  if (kg === 0) return 0; // bodyweight stays bodyweight
  return roundKg(op.mode === "pct" ? kg * (1 + op.amount / 100) : kg + op.amount);
}

function applyOp(it: WorkoutItem, op: CommandOp): WorkoutItem {
  switch (op.field) {
    case "sets": {
      const sets = clamp(Math.round(op.mode === "to" ? op.amount : op.mode === "pct" ? it.sets * (1 + op.amount / 100) : it.sets + op.amount), 1, 12);
      if (!it.setPlan) return { ...it, sets };
      const plan = it.setPlan.slice(0, sets);
      while (plan.length < sets) plan.push({ ...plan[plan.length - 1]! });
      return { ...it, sets, setPlan: plan };
    }
    case "reps":
      return { ...it, reps: changeReps(it.reps, op), ...(it.setPlan ? { setPlan: it.setPlan.map((s) => ({ ...s, reps: changeReps(s.reps, op) })) } : {}) };
    case "kg":
      return { ...it, kg: changeKg(it.kg, op), ...(it.setPlan ? { setPlan: it.setPlan.map((s) => ({ ...s, kg: changeKg(s.kg, op) })) } : {}) };
    case "rest": {
      const v = op.mode === "to" ? op.amount : op.mode === "pct" ? it.restSeconds * (1 + op.amount / 100) : it.restSeconds + op.amount;
      return { ...it, restSeconds: clamp(Math.round(v / 5) * 5, 0, 600) };
    }
    case "rpe": {
      const v = op.mode === "to" ? op.amount : op.mode === "pct" ? it.rpe * (1 + op.amount / 100) : it.rpe + op.amount;
      return { ...it, rpe: clamp(Math.round(v * 2) / 2, 1, 10) };
    }
  }
}

/** Whether the coach's words name this exercise ("squat" matches "Back squat" and "Goblet squat"). */
export function commandTargets(it: WorkoutItem, only: string | undefined): boolean {
  if (!only) return true;
  const name = exerciseById(it.exerciseId).name.toLowerCase();
  return only.split(/\s+/).filter((w) => w.length > 2).every((w) => name.includes(w.replace(/s$/, "")));
}

/** The workout with every change applied, in the order typed. */
export function applyWorkoutCommand(w: Workout, cmd: WorkoutCommand): Workout {
  return { ...w, items: w.items.map((it) => cmd.ops.reduce((acc, op) => (commandTargets(acc, op.only) ? applyOp(acc, op) : acc), it)) };
}

/** Ready-made examples to show under the box. */
export const COMMAND_EXAMPLES = ["Increase sets by 1, reps by 2", "Add 2.5 kg to everything", "10% lighter on squats", "Rest 90s, RPE 8"];
