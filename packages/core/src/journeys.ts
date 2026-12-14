/* Client journeys: the coach plans a client's first weeks once (day 1 a welcome message, day 2 a task,
   day 7 a check-in nudge…) and every client put on the journey follows it, counted from the day they start.
   Steps are messages or tasks, sent as the coach, written by the coach. Nothing sends until the coach switches
   the journey on, and "every new client" is the coach's choice too. The hourly database job
   public.run_journeys() mirrors stepsDue() below. */

import { addDays } from "./lifestyle";
import { daysFrom, TASK_NOTE_MAX, TASK_TITLE_MAX } from "./tasks";

export type JourneyStepKind = "message" | "task";

export interface JourneyStep {
  id: string;
  /** Day 1 = the day the client starts the journey. */
  day: number;
  kind: JourneyStepKind;
  /** The message, or the task's title. {first_name} and {coach} are filled in. */
  text: string;
  /** Tasks only: the note under the title. */
  note: string;
  /** Tasks only: due this many days after it is given, or null. */
  dueInDays: number | null;
}

export interface Journey {
  id: string;
  name: string;
  /** Off = nothing sends, the plan is kept. */
  on: boolean;
  /** Put every client who joins from now on onto this journey. */
  autoNew: boolean;
  steps: JourneyStep[];
}

/** One client on one journey. */
export interface JourneyRun {
  journeyId: string;
  clientId: string;
  /** "YYYY-MM-DD", day 1. */
  startedOn: string;
  /** Step ids already sent. */
  sent: string[];
}

export const JOURNEY_NAME_MAX = 60;
export const JOURNEY_STEPS_MAX = 30;
export const JOURNEY_DAYS_MAX = 120;
export const JOURNEY_MESSAGE_MAX = 1000;
export const JOURNEYS_MAX = 12;

export const JOURNEY_PLACEHOLDERS = [
  { key: "{first_name}", meaning: "the client's first name" },
  { key: "{coach}", meaning: "your first name" },
];

const step = (id: string, day: number, kind: JourneyStepKind, text: string, note = "", dueInDays: number | null = null): JourneyStep => ({ id, day, kind, text, note, dueInDays });

/** A ready-made first fortnight the coach can edit. */
export function starterJourney(id = "journey-start"): Journey {
  return {
    id,
    name: "First two weeks",
    on: false,
    autoNew: false,
    steps: [
      step("s1", 1, "message", "Welcome, {first_name}! Your plan is in the app. Tap Today and start whenever you're ready. Any questions, message me here. {coach}"),
      step("s2", 1, "task", "Fill in your health questions", "So I can plan around anything that hurts.", 1),
      step("s3", 2, "task", "Send your starting photos", "Front, side and back, in good light. Same spot each time.", 2),
      step("s4", 4, "message", "How did the first sessions feel, {first_name}? Tell me if any weight felt too light or too heavy and I'll adjust."),
      step("s5", 7, "task", "Send your first check-in", "Weight, sleep and how the week went. It takes two minutes.", 1),
      step("s6", 14, "message", "Two weeks in, {first_name}. Well done for showing up. Next week I'll start nudging the weights up."),
    ],
  };
}

/** Which day of the journey `today` is (day 1 = the start day). */
export const journeyDay = (startedOn: string, today: string): number => daysFrom(startedOn, today) + 1;

/** Steps that are due by today and not sent yet, in order. Nothing for a journey that's off. */
export function stepsDue(journey: Journey, run: Pick<JourneyRun, "startedOn" | "sent">, today: string): JourneyStep[] {
  if (!journey.on) return [];
  const day = journeyDay(run.startedOn, today);
  return sortSteps(journey.steps).filter((s) => s.day <= day && !run.sent.includes(s.id));
}

/** The next step that hasn't happened, with the date it will go, or null when the journey is finished. */
export function nextStep(journey: Journey, run: Pick<JourneyRun, "startedOn" | "sent">): { step: JourneyStep; on: string } | null {
  const s = sortSteps(journey.steps).find((x) => !run.sent.includes(x.id));
  return s ? { step: s, on: addDays(run.startedOn, s.day - 1) } : null;
}

/** "Day 4 of 14", or "Finished". */
export function journeyProgress(journey: Journey, run: Pick<JourneyRun, "startedOn" | "sent">, today: string): string {
  const last = Math.max(0, ...journey.steps.map((s) => s.day));
  const day = journeyDay(run.startedOn, today);
  if (!last || (day > last && journey.steps.every((s) => run.sent.includes(s.id)))) return "Finished";
  return `Day ${Math.max(1, Math.min(day, last))} of ${last}`;
}

export const sortSteps = (steps: JourneyStep[]): JourneyStep[] => [...steps].sort((a, b) => a.day - b.day || (a.kind === b.kind ? 0 : a.kind === "message" ? -1 : 1));

/** Fills {first_name} and {coach}. */
export const fillJourneyText = (text: string, v: { firstName: string; coach: string }): string =>
  text.replaceAll("{first_name}", v.firstName).replaceAll("{coach}", v.coach).replace(/\s+$/, "");

export function journeyProblem(j: Journey): string | null {
  if (!j.name.trim()) return "Give the journey a name";
  if (j.name.length > JOURNEY_NAME_MAX) return `Keep the name under ${JOURNEY_NAME_MAX} characters`;
  if (!j.steps.length) return "Add at least one step";
  if (j.steps.length > JOURNEY_STEPS_MAX) return `Up to ${JOURNEY_STEPS_MAX} steps`;
  for (const s of j.steps) {
    if (!Number.isInteger(s.day) || s.day < 1 || s.day > JOURNEY_DAYS_MAX) return `Days run from 1 to ${JOURNEY_DAYS_MAX}`;
    if (!s.text.trim()) return s.kind === "message" ? `Write the day ${s.day} message` : `Give the day ${s.day} task a title`;
    if (s.kind === "message" && s.text.length > JOURNEY_MESSAGE_MAX) return `Keep messages under ${JOURNEY_MESSAGE_MAX} characters`;
    if (s.kind === "task" && s.text.length > TASK_TITLE_MAX) return `Keep task titles under ${TASK_TITLE_MAX} characters`;
    if (s.note.length > TASK_NOTE_MAX) return `Keep task notes under ${TASK_NOTE_MAX} characters`;
  }
  return null;
}

/** "3 messages · 3 tasks over 14 days". */
export function journeySummary(j: Journey): string {
  const m = j.steps.filter((s) => s.kind === "message").length;
  const t = j.steps.length - m;
  const days = Math.max(0, ...j.steps.map((s) => s.day));
  const parts = [m && `${m} message${m === 1 ? "" : "s"}`, t && `${t} task${t === 1 ? "" : "s"}`].filter(Boolean);
  return `${parts.join(" · ") || "No steps"}${days ? ` over ${days} day${days === 1 ? "" : "s"}` : ""}`;
}

export function cleanJourney(raw: unknown, fallbackId: string): Journey | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Journey>;
  const steps = (Array.isArray(r.steps) ? r.steps : []).slice(0, JOURNEY_STEPS_MAX).flatMap((x, i): JourneyStep[] => {
    if (!x || typeof x !== "object") return [];
    const s = x as Partial<JourneyStep>;
    const day = Math.round(Number(s.day));
    if (!Number.isFinite(day) || day < 1 || day > JOURNEY_DAYS_MAX) return [];
    const kind: JourneyStepKind = s.kind === "task" ? "task" : "message";
    const text = String(s.text ?? "").slice(0, kind === "task" ? TASK_TITLE_MAX : JOURNEY_MESSAGE_MAX);
    if (!text.trim()) return [];
    const due = typeof s.dueInDays === "number" && Number.isInteger(s.dueInDays) && s.dueInDays >= 0 && s.dueInDays <= 90 ? s.dueInDays : null;
    return [{ id: typeof s.id === "string" && s.id ? s.id.slice(0, 64) : `s${i + 1}`, day, kind, text, note: kind === "task" ? String(s.note ?? "").slice(0, TASK_NOTE_MAX) : "", dueInDays: kind === "task" ? due : null }];
  });
  return { id: typeof r.id === "string" && r.id ? r.id : fallbackId, name: String(r.name ?? "").slice(0, JOURNEY_NAME_MAX), on: !!r.on, autoNew: !!r.autoNew, steps: sortSteps(steps) };
}

/* ---------- Database rows ---------- */

export interface JourneyRow { id: string; coach_id: string; name: string; is_on: boolean; auto_new: boolean; steps: JourneyStep[]; created_at?: string; updated_at?: string }
export interface JourneyRunRow { journey_id: string; client_id: string; coach_id: string; started_on: string; sent: string[] }

export const fromJourneyRow = (r: JourneyRow): Journey => cleanJourney({ id: r.id, name: r.name, on: r.is_on, autoNew: r.auto_new, steps: r.steps }, r.id)!;
export const toJourneyRow = (j: Journey, coachId: string): JourneyRow => ({ id: j.id, coach_id: coachId, name: j.name.trim(), is_on: j.on, auto_new: j.autoNew, steps: sortSteps(j.steps), updated_at: new Date().toISOString() });
export const fromJourneyRunRow = (r: JourneyRunRow): JourneyRun => ({ journeyId: r.journey_id, clientId: r.client_id, startedOn: r.started_on, sent: Array.isArray(r.sent) ? r.sent : [] });
