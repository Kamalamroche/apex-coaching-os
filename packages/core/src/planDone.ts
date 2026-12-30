/* Planned against done: which programme days the client has finished, which they skipped, and how each week went.
   The coach sees it on the programme itself, like a calendar with ticks. Pure, tested. */

import { daysInWeek, sortDays } from "./program";
import type { Program, ProgramDay } from "./types";

/** Day key → when the client last finished that day (ISO). */
export type DoneDays = Record<string, string>;

export type DayStatus = "done" | "missed" | "planned";

/** Done when finished; missed when a later day of the programme is done but this one isn't; otherwise still planned. */
export function dayStatus(program: Program, done: DoneDays, key: string): DayStatus {
  if (done[key]) return "done";
  const order = sortDays(program.days);
  const at = order.findIndex((d) => d.key === key);
  return at >= 0 && order.slice(at + 1).some((d) => done[d.key]) ? "missed" : "planned";
}

export interface WeekDone { planned: number; done: number; missed: number; last: string | null }

export function weekDone(program: Program, done: DoneDays, week: number): WeekDone {
  const days = daysInWeek(program, week);
  let n = 0, m = 0, last: string | null = null;
  for (const d of days) {
    const s = dayStatus(program, done, d.key);
    if (s === "done") { n++; const at = done[d.key]!; if (!last || at > last) last = at; }
    if (s === "missed") m++;
  }
  return { planned: days.length, done: n, missed: m, last };
}

/** "Done Tue 23 Dec" for a finished day. */
export function doneLabel(iso: string): string {
  const d = new Date(iso);
  return `Done ${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
}

/** One line for the week: "2 of 3 done · 1 skipped", or null before anything is planned. */
export function weekDoneLine(w: WeekDone): string | null {
  if (!w.planned) return null;
  if (!w.done && !w.missed) return `${w.planned} planned · nothing done yet`;
  return `${w.done} of ${w.planned} done${w.missed ? ` · ${w.missed} skipped` : ""}`;
}

/** Done days from finished sessions (newest first or any order): the latest finish per day key. */
export function doneFromSessions(rows: { workout_id: string | null; finished_at: string }[]): DoneDays {
  const out: DoneDays = {};
  for (const r of rows) if (r.workout_id && (!out[r.workout_id] || r.finished_at > out[r.workout_id]!)) out[r.workout_id] = r.finished_at;
  return out;
}

export type { ProgramDay };
