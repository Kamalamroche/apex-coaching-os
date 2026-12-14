/* Client tasks: one-off to-dos the coach gives a client ("Send a front photo", "Read the warm-up guide",
   "Book your review"), each with an optional due date. Different from habits, which repeat every day.
   Only the coach sets tasks; the client ticks them off and the coach sees what's done and what's late.
   The coach keeps reusable task templates, and client journeys can hand out tasks on a set day. */

import { addDays } from "./lifestyle";

export type TaskSource = "coach" | "journey";

export interface ClientTask {
  id: string;
  title: string;
  note: string;
  /** "YYYY-MM-DD", or null for no date. */
  dueOn: string | null;
  /** ISO time it was ticked off, or null. */
  doneAt: string | null;
  createdAt: string;
  source: TaskSource;
}

export interface TaskTemplate {
  id: string;
  title: string;
  note: string;
  /** Due this many days after it is given; null for no date. */
  dueInDays: number | null;
}

export const TASK_TITLE_MAX = 80;
export const TASK_NOTE_MAX = 400;
export const TASK_TEMPLATES_MAX = 40;
export const TASK_DUE_MAX_DAYS = 90;

/** Starting templates the coach can keep, change or delete. */
export const STARTER_TASK_TEMPLATES: Omit<TaskTemplate, "id">[] = [
  { title: "Send your starting photos", note: "Front, side and back, in good light. Same spot each time.", dueInDays: 2 },
  { title: "Weigh in three mornings this week", note: "After the toilet, before food or drink.", dueInDays: 7 },
  { title: "Read the warm-up guide", note: "It's in More, then Resources.", dueInDays: 3 },
  { title: "Film your squat from the side", note: "One working set, phone at hip height.", dueInDays: 5 },
  { title: "Book your monthly review", note: "Pick a time in More, then Book.", dueInDays: 7 },
  { title: "Fill in your health questions", note: "So I can plan around anything that hurts.", dueInDays: 1 },
];

/** What's wrong with a task or template before saving, or null. */
export function taskProblem(t: { title: string; note: string; dueInDays?: number | null }): string | null {
  const title = t.title.trim();
  if (!title) return "Give the task a title";
  if (title.length > TASK_TITLE_MAX) return `Keep the title under ${TASK_TITLE_MAX} characters`;
  if (t.note.length > TASK_NOTE_MAX) return `Keep the note under ${TASK_NOTE_MAX} characters`;
  if (t.dueInDays != null && (!Number.isInteger(t.dueInDays) || t.dueInDays < 0 || t.dueInDays > TASK_DUE_MAX_DAYS)) return `Due within ${TASK_DUE_MAX_DAYS} days`;
  return null;
}

/** A task from a template, given today. */
export function taskFromTemplate(t: Omit<TaskTemplate, "id">, today: string, id: string, now = new Date().toISOString(), source: TaskSource = "coach"): ClientTask {
  return { id, title: t.title.trim(), note: t.note.trim(), dueOn: t.dueInDays == null ? null : addDays(today, t.dueInDays), doneAt: null, createdAt: now, source };
}

/** Whole days from `a` to `b` (both "YYYY-MM-DD"). */
export const daysFrom = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export type TaskState = "done" | "late" | "today" | "soon" | "open";

export function taskState(t: ClientTask, today: string): TaskState {
  if (t.doneAt) return "done";
  if (!t.dueOn) return "open";
  const d = daysFrom(today, t.dueOn);
  return d < 0 ? "late" : d === 0 ? "today" : d <= 2 ? "soon" : "open";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Due today", "Due tomorrow", "Due Fri", "Due 3 Jan", "2 days late", "Done". */
export function dueLabel(t: ClientTask, today: string): string {
  if (t.doneAt) return "Done";
  if (!t.dueOn) return "No date";
  const d = daysFrom(today, t.dueOn);
  if (d < 0) return d === -1 ? "1 day late" : `${-d} days late`;
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  const date = new Date(`${t.dueOn}T12:00:00Z`);
  if (d < 7) return `Due ${WEEKDAYS[date.getUTCDay()]}`;
  return `Due ${date.getUTCDate()} ${date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
}

const RANK: Record<TaskState, number> = { late: 0, today: 1, soon: 2, open: 3, done: 4 };

/** Late first, then by due date (no date last), then newest; done at the end, most recent first. */
export function sortTasks(list: ClientTask[], today: string): ClientTask[] {
  return [...list].sort((a, b) => {
    const r = RANK[taskState(a, today)] - RANK[taskState(b, today)];
    if (r) return r;
    if (a.doneAt && b.doneAt) return b.doneAt.localeCompare(a.doneAt);
    if (a.dueOn !== b.dueOn) return a.dueOn === null ? 1 : b.dueOn === null ? -1 : a.dueOn.localeCompare(b.dueOn);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** For the client's Today: what's not done, plus anything ticked today so it doesn't vanish mid-tap. */
export function tasksForToday(list: ClientTask[], today: string, todayStartIso: string): ClientTask[] {
  return sortTasks(list.filter((t) => !t.doneAt || t.doneAt >= todayStartIso), today);
}

/** For the coach: counts across one client's tasks. */
export function taskCounts(list: ClientTask[], today: string): { open: number; late: number; done: number } {
  let open = 0, late = 0, done = 0;
  for (const t of list) {
    const s = taskState(t, today);
    if (s === "done") done += 1;
    else {
      open += 1;
      if (s === "late") late += 1;
    }
  }
  return { open, late, done };
}

export const setTaskDone = (list: ClientTask[], id: string, done: boolean, now = new Date().toISOString()): ClientTask[] =>
  list.map((t) => (t.id === id ? { ...t, doneAt: done ? now : null } : t));

export function cleanTemplates(list: unknown): TaskTemplate[] {
  if (!Array.isArray(list)) return [];
  const out: TaskTemplate[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Partial<TaskTemplate>;
    const t: TaskTemplate = { id: typeof r.id === "string" && r.id ? r.id.slice(0, 64) : `tt-${out.length}`, title: String(r.title ?? "").trim().slice(0, TASK_TITLE_MAX), note: String(r.note ?? "").slice(0, TASK_NOTE_MAX), dueInDays: typeof r.dueInDays === "number" && Number.isInteger(r.dueInDays) && r.dueInDays >= 0 && r.dueInDays <= TASK_DUE_MAX_DAYS ? r.dueInDays : null };
    if (t.title && out.length < TASK_TEMPLATES_MAX) out.push(t);
  }
  return out;
}

/* ---------- Database rows ---------- */

export interface ClientTaskRow {
  id: string;
  coach_id: string;
  client_id: string;
  title: string;
  note: string;
  due_on: string | null;
  done_at: string | null;
  created_at: string;
  source: TaskSource;
}

export const fromTaskRow = (r: ClientTaskRow): ClientTask => ({ id: r.id, title: r.title, note: r.note ?? "", dueOn: r.due_on, doneAt: r.done_at, createdAt: r.created_at, source: r.source === "journey" ? "journey" : "coach" });
export const toTaskRow = (t: ClientTask, coachId: string, clientId: string): ClientTaskRow => ({ id: t.id, coach_id: coachId, client_id: clientId, title: t.title.trim(), note: t.note.trim(), due_on: t.dueOn, done_at: t.doneAt, created_at: t.createdAt, source: t.source });

/** Demo tasks for the sample client. */
export function sampleTasks(today: string): ClientTask[] {
  const at = `${addDays(today, -3)}T09:00:00.000Z`;
  return [
    { id: "demo-task-photos", title: "Send your starting photos", note: "Front, side and back, in good light. Same spot each time.", dueOn: addDays(today, -1), doneAt: null, createdAt: at, source: "journey" },
    { id: "demo-task-squat", title: "Film your squat from the side", note: "One working set, phone at hip height.", dueOn: today, doneAt: null, createdAt: at, source: "coach" },
    { id: "demo-task-warmup", title: "Read the warm-up guide", note: "It's in More, then Resources.", dueOn: addDays(today, 3), doneAt: null, createdAt: at, source: "coach" },
    { id: "demo-task-health", title: "Fill in your health questions", note: "", dueOn: addDays(today, -2), doneAt: `${addDays(today, -2)}T18:20:00.000Z`, createdAt: at, source: "journey" },
  ];
}
