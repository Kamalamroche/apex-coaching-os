import { LAUREL_RANKS, type LaurelId } from "./rewards";
import type { Ring } from "./rings";

/* Dash, the APEX ostrich (9 Dec 2026). The progress IS the character, an idea Kamal brought from a water-app case study:
   - Dash does what the client's day says: stretches in the morning, walks and runs as the Move ring fills,
     drinks as the water goes in, flexes when the coach's workout is done, jumps when all three rings close.
   - Her body follows the streak: soft and fluffy at the start, fit after 3 days, ripped after 10.
   - Each Laurel rank (lifetime workouts) unlocks a new look to collect.
   Pure: the screens pick the clip and the words from here. The coach can hide Dash per client (feature "dash"). */

export type DashMood = "idle" | "bored" | "walk" | "run" | "drink" | "flex" | "cheer" | "rest";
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
  return hour >= 21 ? "rest" : hour >= 14 ? "bored" : "idle";
}

/** The clip for a mood and body. Only standing still shows her body; when she moves, she moves in her fit shape. */
export function dashClip(mood: DashMood, body: DashBody): string {
  // All rings closed gets her victory dance; the jump (cheer) stays for pop-ups and new bests.
  return mood === "idle" ? `idle-${body}` : mood === "cheer" ? "dance" : mood;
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
    case "bored": return "Dash is bored stiff. Close a ring before she comes knocking.";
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

/* Dash and training frequency (9 Dec 2026, Kamal): when the client misses the coach's planned sessions, Dash
   reacts the way an ostrich would: she buries her head in the sand. Kind, never guilt: every line points at
   the next session the COACH planned, so the coach's plan stays in charge. */

export type DashFrequencyKind = "welcome" | "hide" | "sad" | "nudge";
/** intro: a one-off entrance clip that plays first (once a day), then the loop takes over. */
export interface DashFrequency { kind: DashFrequencyKind; clip: string; line: string; missed: number; intro?: string }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (day: string, n: number) => { const t = new Date(`${day}T12:00:00`); t.setDate(t.getDate() + n); return ymd(t); };
/** 0 = Monday … 6 = Sunday, as the coach's programme days are numbered. */
const weekdayOf = (day: string) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;

/**
 * How Dash feels about the client's training frequency, or null when all is on track (the rings then decide).
 * - welcome: trained today after a gap of 4+ days or 2+ missed sessions. She opens her wings.
 * - sad: the week is over for training (no planned day left) and fewer sessions were done than planned.
 * - hide: 1+ planned sessions missed since the last workout, or a week with none. Head in the sand.
 * - nudge: today is planned, not done yet, and it is 4 pm or later. She holds up the stopwatch.
 * Looks back two weeks at most, so a new client is never told off for days before they joined.
 */
export function dashFrequency(input: { today: string; trainedDays: string[]; plannedDays: number[]; hour: number; since?: string }): DashFrequency | null {
  const trained = new Set(input.trainedDays);
  const plan = new Set(input.plannedDays);
  if (!plan.size) return null;
  const start = input.since && input.since > shift(input.today, -14) ? input.since : shift(input.today, -14);
  const trainedToday = trained.has(input.today);
  // Missed planned days before today, back to the last workout.
  let missed = 0;
  let gap = 0;
  let lastFound = false;
  for (let d = shift(input.today, -1); d >= start; d = shift(d, -1)) {
    if (trained.has(d)) { lastFound = true; break; }
    gap++;
    if (plan.has(weekdayOf(d))) missed++;
  }
  const weekGone = !lastFound && gap >= 7;
  if (trainedToday) {
    return missed >= 2 || (lastFound && gap >= 4) || weekGone
      ? { kind: "welcome", clip: "welcome", intro: "zoom", missed, line: "You're back, and Dash couldn't be happier. That's the hardest session done." }
      : null;
  }
  // End of the training week: nothing planned left from today to Sunday.
  const wd = weekdayOf(input.today);
  const monday = shift(input.today, -wd);
  let left = 0; let planned = 0; let done = 0;
  for (let i = 0; i < 7; i++) {
    const d = shift(monday, i);
    if (plan.has(i)) { planned++; if (d >= input.today) left++; }
    if (d < input.today && trained.has(d)) done++;
  }
  if (left === 0 && done < planned && missed > 0) {
    return { kind: "sad", clip: "noodle", missed, line: done === 0
      ? "No sessions this week. Dash misses training with you. A fresh week starts Monday."
      : `${done} of ${planned} sessions this week. Dash is sulking, but next week is a clean slate.` };
  }
  const todayPlanned = plan.has(wd);
  if (weekGone || missed > 0) {
    // The longer the gap, the bigger the drama: head in the sand, then a theatrical faint, then cobwebs.
    const next = todayPlanned ? "Today's session" : "Your next session";
    // Gone quiet for a week: she comes to the glass and knocks.
    if (weekGone) return { kind: "hide", clip: "knock", missed, line: `Knock knock, anyone in there? A week without training, so Dash came looking. ${next} is ready.` };
    if (missed >= 2) return { kind: "hide", clip: "faint", missed, line: `${missed} sessions missed. Dash has fainted from the drama. ${next} brings her round.` };
    return { kind: "hide", clip: "hide", intro: "dive", missed, line: `Dash missed you last session, so her head went in the sand. ${next} brings her out.` };
  }
  // Resting a lot (5+ days since the last workout) without missing a planned day: she still comes knocking.
  if (lastFound && gap >= 5) return { kind: "nudge", clip: "knock", missed, line: `Knock knock. ${gap} days since your last workout. Dash came to check you're OK.` };
  if (todayPlanned && input.hour >= 16) return { kind: "nudge", clip: "knock", missed, line: "Knock knock. Today's session is still waiting for you." };
  return null;
}

export type DashPeekPage = "train" | "progress" | "messages" | "more" | "checkin" | "habits";

/** Dash's small moment at the top of a page: what she is doing there and one line. */
export function dashPeek(page: DashPeekPage, ctx: { hour: number; trainedToday?: boolean; plannedToday?: boolean; unread?: number; coach?: string } ): { clip: string; line: string } {
  const coach = ctx.coach?.split(" ")[0] || "your coach";
  switch (page) {
    case "train":
      if (ctx.trainedToday) return { clip: "flex", line: "Session done. Dash is showing off for you." };
      if (ctx.plannedToday && ctx.hour >= 16) return { clip: "nudge", line: `The clock's ticking. ${coach}'s session is ready when you are.` };
      if (ctx.plannedToday) return { clip: "stretch", line: `Warm up with Dash. ${coach} has today's session ready.` };
      return { clip: "rest", line: "No session planned today. Rest is part of the plan." };
    case "progress": return { clip: "think", line: "Dash is reading your numbers. Every session adds a line to the chart." };
    case "messages": return (ctx.unread ?? 0) > 0
      ? { clip: "wave", line: `${coach} has written to you. Dash says have a read.` }
      : { clip: "wave", line: `${coach} is one message away. Ask anything.` };
    case "checkin": return { clip: "checkin", line: `Dash has the clipboard. Tell ${coach} how your week went.` };
    case "habits": return { clip: ctx.hour < 11 ? "stretch" : "walk", line: "Small things every day. Dash ticks them off with you." };
    default: return ctx.hour < 11 ? { clip: "stretch", line: "Morning. Dash is stretching, ready for your day." }
      : ctx.hour >= 21 ? { clip: "sleepy", line: "Nearly bedtime. Sleep is where the gains land." }
      : { clip: "wave", line: "Everything else lives here. Dash is waving hello." };
  }
}

/* Dash's reminders (9 Dec 2026, Kamal): water, supplements and bedtime. She pops up once per moment while the app is open.
   Only what the coach set: the water and bedtime goals come from the coach's habits, the supplements from the coach's plan. */
export interface DashReminder { key: string; clip: string; line: string }

/** Supplement times and the hours they are "due now". Training ones are left out: training times vary. */
const SUPP_WINDOWS: { when: string[]; from: number; to: number; slot: string; label: string }[] = [
  { when: ["morning", "breakfast"], from: 7, to: 11, slot: "am", label: "this morning's" },
  { when: ["evening"], from: 18, to: 21, slot: "pm", label: "tonight's" },
];

export function dashReminder(input: {
  hour: number; minute?: number;
  water?: { ml: number; goal: number } | null;
  /** Bedtime goal in minutes after 18:00 (bedtimeGoal). */
  bedtime?: number | null;
  supplements?: { name: string; when: string; taken: boolean }[];
}): DashReminder | null {
  const now = ((input.hour * 60 + (input.minute ?? 0) - 1080) + 1440) % 1440;
  if (input.bedtime != null && input.bedtime - now >= 0 && input.bedtime - now <= 45) {
    const bedSupps = (input.supplements ?? []).filter((s) => s.when === "bed" && !s.taken).map((s) => s.name);
    return { key: "bed", clip: "sleepy", line: bedSupps.length
      ? `Bedtime soon. Dash is yawning already. Don't forget your ${bedSupps.join(", ")}.`
      : `Bedtime in ${input.bedtime - now} minutes. Dash is yawning already. Screens off soon.` };
  }
  for (const w of SUPP_WINDOWS) {
    if (input.hour < w.from || input.hour >= w.to) continue;
    const left = (input.supplements ?? []).filter((s) => w.when.includes(s.when) && !s.taken).map((s) => s.name);
    if (left.length) return { key: `supp-${w.slot}`, clip: "pills", line: `Supplement time: ${left.slice(0, 3).join(", ")}${left.length > 3 ? " and more" : ""}. Dash is rattling the bottle.` };
  }
  const water = input.water;
  if (water && water.goal > 0 && input.hour >= 10 && input.hour < 21) {
    const expected = water.goal * Math.min(1, (input.hour - 8) / 12);
    if (water.ml < expected * 0.6) {
      const l = (ml: number) => (ml >= 1000 ? `${(ml / 1000).toFixed(1).replace(/\.0$/, "")} L` : `${ml} ml`);
      return { key: `water-${Math.floor(input.hour / 3)}`, clip: "thirsty", line: `Thirsty? ${l(water.ml)} of ${l(water.goal)} so far. Dash says grab a glass.` };
    }
  }
  return null;
}
