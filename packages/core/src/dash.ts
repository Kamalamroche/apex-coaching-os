import { LAUREL_RANKS, type LaurelId } from "./rewards";
import type { Ring } from "./rings";

/* Dash, the APEX ostrich (9 Dec 2026). The progress IS the character, an idea Kamal brought from a water-app case study:
   - Dash does what the client's day says: stretches in the morning, walks and runs as the Move ring fills,
     drinks as the water goes in, flexes when the coach's workout is done, jumps when all three rings close.
   - Her body follows the streak: soft and fluffy at the start, fit after 3 days, ripped after 10.
   - Each Laurel rank (lifetime workouts) unlocks a new look to collect.
   Pure: the screens pick the clip and the words from here. The coach can hide Dash per client (feature "dash"). */

export type DashMood = "idle" | "walk" | "run" | "drink" | "flex" | "cheer" | "rest";
export type DashBody = "soft" | "fit" | "ripped";

/** Streak days needed for each body. */
export const DASH_FIT_AT = 3;
export const DASH_RIPPED_AT = 10;

export function dashBody(streakDays: number): DashBody {
  const d = Math.max(0, Math.floor(streakDays || 0));
  return d >= DASH_RIPPED_AT ? "ripped" : d >= DASH_FIT_AT ? "fit" : "soft";
}

/** The next body and how many more streak days it needs; null once she is ripped. */
export function dashNextBody(streakDays: number): { body: DashBody; days: number } | null {
  const d = Math.max(0, Math.floor(streakDays || 0));
  if (d < DASH_FIT_AT) return { body: "fit", days: DASH_FIT_AT - d };
  if (d < DASH_RIPPED_AT) return { body: "ripped", days: DASH_RIPPED_AT - d };
  return null;
}

const ringOf = (rings: Ring[], key: Ring["key"]) => rings.find((r) => r.key === key);

/**
 * What Dash is doing now, from today's rings and the hour (0-23). She only moves when the client does:
 * all closed → cheer, workout done → flex, Move under way → walk then run, only water in → drink,
 * nothing yet → idle, or rest late in the evening.
 */
export function dashMood(rings: Ring[], hour: number): DashMood {
  if (rings.length && rings.every((r) => r.closed)) return "cheer";
  const train = ringOf(rings, "train");
  const move = ringOf(rings, "move");
  const fuel = ringOf(rings, "fuel");
  if (train?.closed) return "flex";
  if (move && move.value >= 0.5) return "run";
  if ((move && move.value > 0) || (train && train.value > 0)) return "walk";
  if (fuel && fuel.value > 0) return "drink";
  return hour >= 21 ? "rest" : "idle";
}

/** The clip for a mood and body. Only standing still shows her body; when she moves, she moves in her fit shape. */
export function dashClip(mood: DashMood, body: DashBody): string {
  return mood === "idle" ? `idle-${body}` : mood;
}

/** One short line under Dash on Today. */
export function dashLine(mood: DashMood, rings: Ring[]): string {
  const move = ringOf(rings, "move");
  const fuel = ringOf(rings, "fuel");
  switch (mood) {
    case "cheer": return "All three rings closed. Dash is over the moon.";
    case "flex": return "Workout done. Dash is showing off for you.";
    case "run": return `Dash is flying with you. Move: ${move?.detail ?? "on its way"}.`;
    case "walk": return "Dash is on the move with you. Keep going and she'll run.";
    case "drink": return `Dash is topping up with you. Fuel: ${fuel?.detail ?? "on its way"}.`;
    case "rest": return "Rest is part of the plan. Dash is putting her feet up.";
    default: return "Dash is ready when you are. Close a ring and she gets moving.";
  }
}

/** The streak caption: where her body is and what the next one takes. */
export function dashBodyLine(streakDays: number): string {
  const d = Math.max(0, Math.floor(streakDays || 0));
  const next = dashNextBody(d);
  const now = dashBody(d);
  const where = now === "ripped" ? "Dash is ripped" : now === "fit" ? "Dash is getting strong" : "Dash is just getting going";
  const streak = d === 1 ? "1-day streak" : d > 1 ? `${d}-day streak` : "No streak yet";
  if (!next) return `${streak}. ${where}. Keep the streak and she stays that way.`;
  return `${streak}. ${where}. ${next.days} more ${next.days === 1 ? "day" : "days"} and she's ${next.body}.`;
}

/* ---------- The collection: one look per Laurel rank ---------- */

export type DashLookId = "rookie" | LaurelId;

export interface DashLook {
  id: DashLookId;
  name: string;
  /** Lifetime workouts that unlock it. */
  at: number;
  unlocked: boolean;
  /** "Unlocked" or "12 more workouts". */
  status: string;
}

const LOOK_NAMES: Record<DashLookId, string> = {
  rookie: "Rookie Dash",
  bronze: "Bronze Dash",
  silver: "Silver Dash",
  gold: "Golden Dash",
  marble: "Marble Dash",
  olympian: "Olympian Dash",
};

/** Every look in order, with which ones the client has earned by lifetime workouts. */
export function dashLooks(workouts: number): DashLook[] {
  const w = Math.max(0, Math.floor(workouts || 0));
  const all: { id: DashLookId; at: number }[] = [{ id: "rookie", at: 0 }, ...LAUREL_RANKS.map((r) => ({ id: r.id, at: r.at }))];
  return all.map(({ id, at }) => {
    const unlocked = w >= at;
    const left = at - w;
    return { id, name: LOOK_NAMES[id], at, unlocked, status: unlocked ? "Unlocked" : `${left} more workout${left === 1 ? "" : "s"}` };
  });
}

/** The look Dash wears: the one the client picked if they have earned it, otherwise the best one earned. */
export function dashWornLook(workouts: number, picked: string | null | undefined): DashLookId {
  const looks = dashLooks(workouts);
  const chosen = looks.find((l) => l.id === picked && l.unlocked);
  if (chosen) return chosen.id;
  return [...looks].reverse().find((l) => l.unlocked)!.id;
}

/* ---------- Sharing: every share is a small ad for the coach and the app ---------- */

/** The line on the "Dash and I" share card. `what` is the workout name when one was finished. */
export function dashShareLine(mood: DashMood, what?: string | null): string {
  switch (mood) {
    case "cheer": return "Dash and I closed all three rings today.";
    case "flex": return what ? `Dash and I smashed ${what} today.` : "Dash and I trained today.";
    case "run": return "Dash and I were on the move today.";
    case "drink": return "Dash and I hit our water today.";
    default: return "Dash and I showed up today.";
  }
}

/** Dash on the steps habit: walking once the client is moving, running from half way, flexing when it's done. */
export function dashStepsClip(pct: number, done: boolean): string {
  if (done || pct >= 1) return "flex";
  if (pct >= 0.5) return "run";
  return pct > 0 ? "walk" : "idle-fit";
}

/** Dash on the bedtime habit: tucked up asleep once it's ticked, yawning with her pillow until then. */
export const dashBedClip = (done: boolean): string => (done ? "sleep" : "sleepy");

/** Dash on the food page: what she does and says from the day's food against the coach's targets. */
export function dashFood(eaten: { kcal: number; proteinG: number }, target: { kcal: number; proteinG: number } | null, logs: number, body: DashBody = "fit"): { clip: string; line: string } {
  if (!logs) return { clip: `idle-${body}`, line: "Nothing logged yet. Dash is waiting for breakfast." };
  if (!target) return { clip: "meal", line: `${logs} logged today. Dash is eating with you.` };
  const pct = target.kcal ? eaten.kcal / target.kcal : 0;
  if (pct > 1.05) return { clip: `idle-${body}`, line: "A little over today. One day doesn't change the week." };
  if (pct >= 0.9) return { clip: "cheer", line: "Right on target. Dash is cheering." };
  if (target.proteinG && eaten.proteinG >= target.proteinG) return { clip: "flex", line: "Protein goal hit. Dash is flexing." };
  const left = Math.max(0, Math.round(target.proteinG - eaten.proteinG));
  return { clip: "meal", line: left ? `${left} g of protein to go. Dash is on it.` : "Good fuel so far. Keep going." };
}

/** The wins Dash pops up for, live, anywhere in the client app. */
export type DashWin = "habit" | "habits-all" | "meal" | "checkin" | "rank" | "supplements" | "protein" | "on-target";

/** Dash's clip and line for a win. `name` is the coach for a check-in, or the rank for a new Laurel rank. */
export function dashWin(win: DashWin, name = ""): { clip: string; line: string } {
  switch (win) {
    case "habit": return { clip: "flex", line: "Ticked. Dash felt that one." };
    case "habits-all": return { clip: "cheer", line: "Every habit done today. Dash is buzzing." };
    case "meal": return { clip: "meal", line: "Logged. Good fuel for the work." };
    case "checkin": return { clip: "checkin", line: name ? `Check-in sent. ${name} will see it.` : "Check-in sent." };
    case "rank": return { clip: "podium", line: name ? `${name} Dash unlocked. New look in her collection.` : "New look in Dash's collection." };
    case "supplements": return { clip: "drink", line: "Every supplement taken today. Dash approves." };
    case "protein": return { clip: "flex", line: "Protein goal hit. That's how muscle gets built." };
    case "on-target": return { clip: "cheer", line: "Right on target today. Dash is impressed." };
  }
}
