/* Hands-free workout timer: intervals, Tabata, EMOM, AMRAP and For time on the client's own phone. It runs on the
 * same block engine as a coach's live session (liveSession.ts), so pause, resume and skip behave the same. This file
 * adds the recipes, the coach voice (what it says and when) and the spoken commands. Rule-based and pure, so it is
 * unit tested and says the same thing every time. */

import { buildIntervals, liveClock, type LivePlan, type LiveState, type LiveView } from "./liveSession";
import { spokenTime, wordsToDigits } from "./voiceCoach";

export type TimerKind = "intervals" | "tabata" | "emom" | "amrap" | "fortime";

export interface TimerSetup {
  kind: TimerKind;
  /** Work seconds (intervals). */
  work: number;
  /** Rest seconds (intervals). */
  rest: number;
  /** Rounds (intervals, EMOM minutes). */
  rounds: number;
  /** Minutes on the clock (AMRAP, For time cap). */
  minutes: number;
  /** Seconds between EMOM rounds; 60 is every minute, 90 every minute and a half. */
  every: number;
}

export const TIMER_KINDS: { kind: TimerKind; label: string; line: string }[] = [
  { kind: "intervals", label: "Intervals", line: "Work and rest, round after round" },
  { kind: "tabata", label: "Tabata", line: "8 rounds of 20 on, 10 off" },
  { kind: "emom", label: "EMOM", line: "A new round on every minute" },
  { kind: "amrap", label: "AMRAP", line: "As many rounds as you can" },
  { kind: "fortime", label: "For time", line: "A stopwatch with a time cap" },
];

export const DEFAULT_SETUP: Record<TimerKind, TimerSetup> = {
  intervals: { kind: "intervals", work: 40, rest: 20, rounds: 8, minutes: 0, every: 60 },
  tabata: { kind: "tabata", work: 20, rest: 10, rounds: 8, minutes: 0, every: 60 },
  emom: { kind: "emom", work: 0, rest: 0, rounds: 10, minutes: 0, every: 60 },
  amrap: { kind: "amrap", work: 0, rest: 0, rounds: 1, minutes: 12, every: 60 },
  fortime: { kind: "fortime", work: 0, rest: 0, rounds: 1, minutes: 20, every: 60 },
};

/** Seconds to get ready before the first round. */
export const GET_READY = 10;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : lo)));

/** The setup with every number inside sensible limits. */
export function cleanSetup(s: TimerSetup): TimerSetup {
  return {
    kind: s.kind,
    work: clamp(s.work, 5, 600),
    rest: clamp(s.rest, 0, 600),
    rounds: clamp(s.rounds, 1, 60),
    minutes: clamp(s.minutes, 1, 90),
    every: clamp(s.every, 15, 300),
  };
}

/** The blocks the timer runs through. Everything starts with a short "Get ready". */
export function timerPlan(raw: TimerSetup): LivePlan {
  const s = cleanSetup(raw);
  const ready = { name: "Get ready", seconds: GET_READY, kind: "rest" as const };
  switch (s.kind) {
    case "tabata":
      return buildIntervals({ title: "Tabata", work: 20, rest: 10, rounds: 8, moves: ["Work"] });
    case "intervals":
      return buildIntervals({ title: `Intervals ${s.work} / ${s.rest}`, work: s.work, rest: s.rest, rounds: s.rounds, moves: ["Work"] });
    case "emom":
      return {
        title: s.every === 60 ? `EMOM ${s.rounds} minutes` : `Every ${liveClock(s.every)} × ${s.rounds}`,
        blocks: [ready, ...Array.from({ length: s.rounds }, (_, i) => ({ name: s.every === 60 ? `Minute ${i + 1}` : `Round ${i + 1}`, seconds: s.every, kind: "work" as const }))],
      };
    case "amrap":
      return { title: `AMRAP ${s.minutes} minutes`, blocks: [ready, { name: "As many rounds as you can", seconds: s.minutes * 60, kind: "work" }] };
    case "fortime":
      return { title: `For time · ${s.minutes} minute cap`, blocks: [ready, { name: "For time", seconds: s.minutes * 60, kind: "work" }] };
  }
}

/** Total seconds, get ready included. */
export const timerSeconds = (p: LivePlan): number => p.blocks.reduce((a, b) => a + b.seconds, 0);

/** One line for the setup screen: "8 rounds · 8:00 in all". */
export function timerSummary(s: TimerSetup): string {
  const p = timerPlan(s);
  const work = p.blocks.filter((b) => b.kind === "work").length;
  const all = liveClock(timerSeconds(p) - GET_READY);
  if (s.kind === "amrap" || s.kind === "fortime") return `${all} on the clock`;
  return `${work} ${work === 1 ? "round" : "rounds"} · ${all} in all`;
}

/** For time counts up: what the big clock shows is the time taken so far, not the time left. */
export const countsUp = (s: TimerSetup, v: LiveView): boolean => s.kind === "fortime" && v.block?.kind === "work";

/** The clock to show for a view: time left, or time taken on For time. */
export function timerClock(s: TimerSetup, v: LiveView): string {
  if (!v.block) return "0:00";
  return liveClock(countsUp(s, v) ? Math.max(0, v.block.seconds - v.left) : v.left);
}

/** Adds (or with a negative number, takes off) seconds from the block running now. Never below 1 second left. */
export function addTime(s: LiveState, now: number, seconds: number): LiveState {
  const ms = seconds * 1000;
  if (s.status === "paused") return { ...s, leftMs: Math.max(1000, s.leftMs + ms), sentAt: now };
  if (s.status !== "live") return s;
  return { ...s, endsAt: Math.max(now + 1000, s.endsAt + ms), sentAt: now };
}

/* ---------- What the coach voice says ---------- */

export interface Heard {
  index: number;
  left: number;
}

const workCount = (p: LivePlan) => p.blocks.filter((b) => b.kind === "work").length;
const roundOf = (p: LivePlan, index: number) => p.blocks.slice(0, index + 1).filter((b) => b.kind === "work").length;

/** Said as a block starts. */
export function blockLine(s: TimerSetup, plan: LivePlan, v: LiveView): string {
  const b = v.block!;
  const total = workCount(plan);
  if (b.name === "Get ready") return `${plan.title}. Get ready. ${GET_READY} seconds.`;
  if (b.kind === "rest") return `Rest. ${spokenTime(b.seconds)}.${v.next ? ` Round ${roundOf(plan, v.index) + 1} next.` : ""}`;
  if (s.kind === "amrap") return `Go. ${spokenTime(b.seconds)} on the clock. As many rounds as you can.`;
  if (s.kind === "fortime") return `Go. The clock is running. Time cap ${spokenTime(b.seconds)}.`;
  const n = roundOf(plan, v.index);
  if (n === total) return total === 1 ? "Go." : "Last round. Go.";
  return `Round ${n} of ${total}. Go.`;
}

/**
 * What to say now, or null to stay quiet. Called on every tick with what was last heard; speaks once per moment:
 * the start of each block, halfway on long work, one minute and 30 seconds left, 10 seconds, then 3, 2, 1.
 * For time also calls out each full minute taken.
 */
export function timerCue(s: TimerSetup, plan: LivePlan, v: LiveView, last: Heard | null): string | null {
  if (v.status === "done" || v.status === "ended") return last && last.index < plan.blocks.length ? (s.kind === "fortime" ? "Time cap. Stop." : "Time. Great work.") : null;
  if (v.status !== "live" || !v.block) return null;
  if (!last || last.index !== v.index) return blockLine(s, plan, v);
  if (last.left === v.left) return null;
  const b = v.block;
  const crossed = (mark: number) => last.left > mark && v.left <= mark;
  if (v.left <= 3 && v.left >= 1 && crossed(v.left)) return String(v.left);
  if (b.kind === "work") {
    if (s.kind === "fortime" && b.seconds - v.left > 0 && (b.seconds - v.left) % 60 === 0 && v.left > 60) return spokenTime(b.seconds - v.left) + ".";
    if (b.seconds >= 180 && crossed(60)) return "One minute left.";
    if (b.seconds >= 90 && crossed(30)) return "30 seconds left.";
    if (b.seconds >= 40 && b.seconds < 180 && s.kind !== "emom" && crossed(Math.floor(b.seconds / 2))) return "Halfway.";
    if (b.seconds >= 30 && crossed(10)) return "10 seconds.";
  } else if (b.seconds >= 20 && crossed(5) && v.next) {
    return "5 seconds. Get ready.";
  }
  return null;
}

/** Where the timer is, said when asked: "Round 3 of 8. 25 seconds left." */
export function statusLine(s: TimerSetup, plan: LivePlan, v: LiveView): string {
  if (!v.block) return "The timer has finished.";
  const taken = v.block.seconds - v.left;
  const when = countsUp(s, v) ? `${spokenTime(taken)} gone.` : `${spokenTime(v.left)} left.`;
  if (v.block.name === "Get ready") return `Get ready. ${when}`;
  if (v.block.kind === "rest") return `Resting. ${when}`;
  const total = workCount(plan);
  return `${total > 1 ? `Round ${roundOf(plan, v.index)} of ${total}. ` : ""}${when}${v.status === "paused" ? " Paused." : ""}`;
}

export const TIMER_HELP = "You can say: start. Pause. Resume. Next. Back. Add 30 seconds. Round, to count a round. Where am I. Reset. Finish.";

/* ---------- What the client can say ---------- */

export type TimerCommand =
  | { kind: "start" }
  | { kind: "pause" }
  | { kind: "resume" }
  | { kind: "next" }
  | { kind: "back" }
  | { kind: "add"; seconds: number }
  | { kind: "status" }
  | { kind: "reset" }
  | { kind: "finish" }
  | { kind: "help" }
  | { kind: "tally" }
  | { kind: "stopListening" };

const has = (t: string, re: RegExp) => re.test(t);

/** A spoken phrase as a timer command, or null for gym chatter. */
export function parseTimerCommand(heard: string): TimerCommand | null {
  const t = ` ${wordsToDigits(heard)} `;
  if (has(t, / (stop listening|hands free off|mic off|microphone off) /)) return { kind: "stopListening" };
  if (has(t, / (finish|end|stop) (the )?(timer|workout|session) | i'?m (done|finished) | finish /)) return { kind: "finish" };
  if (has(t, / (reset|restart|start (again|over)) /)) return { kind: "reset" };
  if (has(t, / (pause|hold on|hang on|wait|stop) /)) return { kind: "pause" };
  if (has(t, / (round done|round|plus 1|lap|tally) /) && !has(t, / (where|what|how|next|skip|back|previous) /)) return { kind: "tally" };
  if (has(t, / (resume|continue|carry on|unpause|keep going) /)) return { kind: "resume" };
  const num = /(\d+)/.exec(t);
  if (num && has(t, / (add|more|extra|plus|another) /)) {
    const n = Number(num[1]);
    return { kind: "add", seconds: Math.min(600, has(t, / (minutes?|mins?) /) ? n * 60 : n) };
  }
  if (has(t, / (another|one more|a) minute /) && has(t, / (add|more|another|extra) /)) return { kind: "add", seconds: 60 };
  if (has(t, / (next|skip) /)) return { kind: "next" };
  if (has(t, / (go back|previous|back) /)) return { kind: "back" };
  if (has(t, / (where am i|how long|time left|how much|status|what round|repeat) /)) return { kind: "status" };
  if (has(t, / (help|what can i say|commands) /)) return { kind: "help" };
  if (has(t, / (start|go|begin|let'?s go|ready) /)) return { kind: "start" };
  return null;
}
