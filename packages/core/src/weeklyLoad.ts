/**
 * Weekly training load: every finished session and activity scored as minutes × how hard it felt (session RPE, 1–10),
 * added up per Monday-to-Sunday week and compared with the client's own range from the four weeks before.
 * Pure: the screen passes in sessions, activities and "now".
 */
import { activityLoad, type Activity, type Sport } from "./activity";
import type { RecentSession } from "./types";

/** Effort used when a session has no RPE, the same as activityLoad. */
export const DEFAULT_RPE = 5;
/** Weeks before this one that set the range. */
export const RANGE_WEEKS = 4;
/** The range runs from LOW to HIGH × the four-week average; "well above" starts at WELL. */
export const RANGE_LOW = 0.8;
export const RANGE_HIGH = 1.3;
export const RANGE_WELL = 1.5;

export type LoadKind = "strength" | Sport;
export interface LoadEntry {
  id: string;
  /** ISO time. */
  at: string;
  name: string;
  kind: LoadKind;
  minutes: number;
  /** As logged; null when the client gave none. */
  rpe: number | null;
  load: number;
}

/** "building" = fewer than two earlier weeks with training, so there is no range yet. */
export type LoadStatus = "none" | "building" | "below" | "in" | "above" | "well";

export interface LoadWeek {
  /** Monday, YYYY-MM-DD (local). */
  start: string;
  total: number;
  /** Monday first. */
  days: number[];
  items: LoadEntry[];
  /** The range from the four weeks before; null while building. */
  range: { low: number; high: number; avg: number } | null;
  status: LoadStatus;
  /** Change against the four-week average, in %; null without a range. */
  vsAvg: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local Monday 00:00 of the week holding `d`. */
export function loadMonday(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

/** Strength sessions and activities as one list of scored items, newest first. */
export function loadEntries(sessions: (RecentSession & { rpe?: number })[], activities: Activity[]): LoadEntry[] {
  const out: LoadEntry[] = [];
  sessions.forEach((s, i) => {
    const rpe = s.rpe && s.rpe > 0 ? s.rpe : null;
    out.push({ id: `s${i}-${s.at}`, at: s.at, name: s.workoutName, kind: "strength", minutes: s.minutes, rpe, load: Math.round(s.minutes * (rpe ?? DEFAULT_RPE)) });
  });
  for (const a of activities) out.push({ id: a.id, at: a.startedAt, name: a.name, kind: a.sport, minutes: Math.round(a.movingSeconds / 60), rpe: a.rpe ?? null, load: activityLoad(a) });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export function loadStatus(total: number, range: LoadWeek["range"]): LoadStatus {
  if (total <= 0) return "none";
  if (!range) return "building";
  if (total < range.low) return "below";
  if (total <= range.high) return "in";
  return total > range.avg * RANGE_WELL ? "well" : "above";
}

/** The last `count` weeks, oldest first; the last one is the week holding `now`. */
export function loadWeeks(items: LoadEntry[], count = 16, now = new Date()): LoadWeek[] {
  const first = loadMonday(now);
  first.setDate(first.getDate() - (count - 1 + RANGE_WEEKS) * 7);
  const all: Omit<LoadWeek, "range" | "status" | "vsAvg">[] = [];
  for (let w = 0; w < count + RANGE_WEEKS; w++) {
    const d = new Date(first);
    d.setDate(d.getDate() + w * 7);
    all.push({ start: ymd(d), total: 0, days: [0, 0, 0, 0, 0, 0, 0], items: [] });
  }
  const startMs = first.getTime();
  for (const it of items) {
    const t = new Date(it.at);
    const day = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - startMs) / 864e5);
    const w = Math.floor(day / 7);
    if (w < 0 || w >= all.length) continue;
    const wk = all[w]!;
    wk.total += it.load;
    wk.days[day - w * 7]! += it.load;
    wk.items.push(it);
  }
  return all.slice(RANGE_WEEKS).map((wk, i) => {
    const prior = all.slice(i, i + RANGE_WEEKS);
    const trained = prior.filter((p) => p.total > 0).length;
    const avg = prior.reduce((s, p) => s + p.total, 0) / RANGE_WEEKS;
    const range = trained >= 2 && avg > 0 ? { low: Math.round(avg * RANGE_LOW), high: Math.round(avg * RANGE_HIGH), avg: Math.round(avg) } : null;
    return { ...wk, range, status: loadStatus(wk.total, range), vsAvg: range ? Math.round(((wk.total - range.avg) / range.avg) * 100) : null };
  });
}

/** The headline and the one-line note for a week, in the client's words, or the coach's when `client` (a first name) is given.
    `current` = the week is not over yet. */
export function loadCopy(w: LoadWeek, current: boolean, coach = "your coach", client?: string): { title: string; note: string } {
  if (client) return coachLoadCopy(w, current, client);
  const pct = w.vsAvg === null ? "" : `${w.vsAvg > 0 ? "+" : "−"}${Math.abs(w.vsAvg)}%`;
  switch (w.status) {
    case "none":
      return current ? { title: "No training yet", note: "Finish a session and your week starts here." } : { title: "Rest week", note: "No sessions logged this week." };
    case "building":
      return { title: "Building your range", note: "Two weeks of training set your personal range." };
    case "below":
      return current ? { title: "Below your range so far", note: `${pct} on your last four weeks. There is still time this week.` } : { title: "Below your range", note: "A lighter week. These can be good for recovery." };
    case "in":
      return { title: "In your range", note: "A steady week, close to what your body is used to." };
    case "above":
      return { title: "Above your range", note: `${pct} on your last four weeks. Sleep and eat well to back it up.` };
    case "well":
      return { title: "Well above your range", note: `${pct} on your last four weeks. Check in with ${coach} before adding more.` };
  }
}

function coachLoadCopy(w: LoadWeek, current: boolean, client: string): { title: string; note: string } {
  const pct = w.vsAvg === null ? "" : `${w.vsAvg > 0 ? "+" : "−"}${Math.abs(w.vsAvg)}%`;
  switch (w.status) {
    case "none":
      return { title: current ? "No training yet" : "Rest week", note: current ? `Nothing logged by ${client} this week so far.` : `${client} logged no sessions this week.` };
    case "building":
      return { title: "Building a range", note: `Two weeks of training set ${client}'s personal range.` };
    case "below":
      return current ? { title: "Below range so far", note: `${pct} on ${client}'s last four weeks, with days still to go.` } : { title: "Below range", note: `A lighter week for ${client}. Fine if planned; worth a word if not.` };
    case "in":
      return { title: "In range", note: `A steady week, close to what ${client} is used to.` };
    case "above":
      return { title: "Above range", note: `${pct} on ${client}'s last four weeks. Keep an eye on sleep and soreness.` };
    case "well":
      return { title: "Well above range", note: `${pct} on ${client}'s last four weeks. Consider a lighter week or a check-in.` };
  }
}

/** The week to flag to the coach: this week or last week well above range, else null. */
export function loadSpike(weeks: LoadWeek[]): LoadWeek | null {
  return [...weeks.slice(-2)].reverse().find((w) => w.status === "well") ?? null;
}

/** Demo history: 20 weeks of four planned sessions plus some cardio, with an easy week and a recent spike, ending `now`. */
export function sampleLoadEntries(now = new Date()): LoadEntry[] {
  const plan: [day: number, name: string, kind: LoadKind, min: number, rpe: number][] = [
    [0, "Lower A · Strength", "strength", 48, 7], [1, "Easy run", "run", 32, 4], [2, "Upper A · Strength", "strength", 45, 7],
    [3, "Lower B · Volume", "strength", 52, 7], [5, "Upper B · Volume", "strength", 50, 6], [6, "Richmond Park ride", "ride", 70, 5],
  ];
  const scale = [0.9, 0.95, 1, 1, 1.05, 0.95, 1.05, 1.1, 0.55, 1, 1.05, 1.1, 1.05, 1.15, 1.1, 1.2, 0.6, 1.1, 1.55, 1];
  const monday = loadMonday(now);
  const out: LoadEntry[] = [];
  scale.forEach((k, i) => {
    const wk = new Date(monday);
    wk.setDate(wk.getDate() - (scale.length - 1 - i) * 7);
    plan.forEach(([day, name, kind, min, rpe], j) => {
      if (k < 0.7 && j % 2) return; // easy weeks drop every other session
      const at = new Date(wk);
      at.setDate(at.getDate() + day);
      at.setHours(kind === "strength" ? 7 : 18, 30);
      if (at > now) return;
      const minutes = Math.round(min * Math.min(1.2, Math.max(0.8, k)));
      const r = Math.max(3, Math.min(9, Math.round(rpe * (k > 1.3 ? 1.25 : 1))));
      out.push({ id: `demo-${i}-${j}`, at: at.toISOString(), name, kind, minutes, rpe: r, load: minutes * r });
    });
  });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
