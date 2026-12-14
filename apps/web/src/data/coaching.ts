import {
  DEMO_CLIENT_ID, addDays, cleanJourney, cleanMeasures, cleanShelf, cleanTemplates, fromClientMeasuresRow, fromJourneyRow, fromJourneyRunRow, fromMeasureEntryRow, fromShelfRow, fromTaskRow,
  journeyProblem, localDate, measureProblem, putEntry, sampleMeasureEntries, sampleMeasures, sampleTasks, setTaskDone, shelfProblem, starterJourney, taskProblem, toClientMeasuresRow, toJourneyRow,
  toShelfRow, toTaskRow, validMeasureValue,
  type ClientMeasuresRow, type ClientTask, type ClientTaskRow, type CoachShelfRow, type CustomMeasure, type Journey, type JourneyRow, type JourneyRun, type JourneyRunRow, type MeasureEntry,
  type MeasureEntryRow, type ShelfSession, type TaskTemplate, STARTER_TASK_TEMPLATES,
} from "@apex/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, createElement, useContext, type ReactNode } from "react";

/* Client journeys, tasks, custom measures and the session shelf, for both sides.
   The coach writes all of it; the client ticks tasks, logs measures and picks shelf sessions.
   Demo: this browser (shared by the coach and client tabs). Live: Supabase (20261220090000_journeys_tasks_shelf.sql). */

export interface CoachingApi {
  side: "coach" | "client";
  live: boolean;
  tasks: {
    /** Coach: one client's tasks. Client: their own (clientId ignored). */
    list(clientId: string): Promise<ClientTask[]>;
    add(clientId: string, t: ClientTask): Promise<void>;
    remove(id: string): Promise<void>;
    setDone(id: string, done: boolean): Promise<void>;
  };
  templates: {
    list(): Promise<TaskTemplate[]>;
    save(list: TaskTemplate[]): Promise<void>;
  };
  journeys: {
    list(): Promise<{ journeys: Journey[]; runs: JourneyRun[] }>;
    save(j: Journey): Promise<void>;
    remove(id: string): Promise<void>;
    /** Puts a client on a journey from `startedOn` (day 1). */
    start(clientId: string, journeyId: string, startedOn: string): Promise<void>;
    stop(clientId: string, journeyId: string): Promise<void>;
  };
  measures: {
    /** Coach: one client's. Client: their own (clientId ignored). */
    load(clientId: string): Promise<{ measures: CustomMeasure[]; entries: MeasureEntry[] }>;
    setMeasures(clientId: string, list: CustomMeasure[]): Promise<void>;
    log(clientId: string, e: MeasureEntry): Promise<void>;
  };
  shelf: {
    list(): Promise<ShelfSession[]>;
    save(list: ShelfSession[]): Promise<void>;
  };
}

export const COACHING_NEEDS_SQL = "This needs the latest database update (20261220090000_journeys_tasks_shelf.sql)";
const missing = (e: { code?: string } | null) => ["42P01", "PGRST205", "PGRST202", "42883"].includes(e?.code ?? "");
const fail = (e: { code?: string; message: string }) => new Error(missing(e) ? COACHING_NEEDS_SQL : e.message);
const check = (p: string | null) => { if (p) throw new Error(p); };
const today = () => localDate(new Date());

export function liveCoaching(db: SupabaseClient, who: { side: "coach" | "client"; coachId: string; me: string }): CoachingApi {
  const clientOf = (clientId: string) => (who.side === "client" ? who.me : clientId);
  return {
    side: who.side,
    live: true,
    tasks: {
      async list(clientId) {
        const { data, error } = await db.from("client_tasks").select("*").eq("client_id", clientOf(clientId)).order("created_at", { ascending: false }).limit(200).returns<ClientTaskRow[]>();
        if (error) throw fail(error);
        return (data ?? []).map(fromTaskRow);
      },
      async add(clientId, t) {
        check(taskProblem(t));
        const { error } = await db.from("client_tasks").insert(toTaskRow(t, who.coachId, clientId));
        if (error) throw fail(error);
      },
      async remove(id) {
        const { error } = await db.from("client_tasks").delete().eq("id", id);
        if (error) throw fail(error);
      },
      async setDone(id, done) {
        const { error } = await db.from("client_tasks").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
        if (error) throw fail(error);
      },
    },
    templates: {
      async list() {
        const { data, error } = await db.from("coach_task_templates").select("templates").eq("coach_id", who.coachId).maybeSingle<{ templates: { items: TaskTemplate[] } }>();
        if (error) throw fail(error);
        return data ? cleanTemplates(data.templates?.items) : STARTER_TASK_TEMPLATES.map((t, i) => ({ ...t, id: `starter-${i}` }));
      },
      async save(list) {
        const { error } = await db.from("coach_task_templates").upsert({ coach_id: who.coachId, templates: { items: cleanTemplates(list) }, updated_at: new Date().toISOString() });
        if (error) throw fail(error);
      },
    },
    journeys: {
      async list() {
        const [j, r] = await Promise.all([
          db.from("coach_journeys").select("*").eq("coach_id", who.coachId).order("created_at").returns<JourneyRow[]>(),
          db.from("journey_runs").select("*").eq("coach_id", who.coachId).returns<JourneyRunRow[]>(),
        ]);
        const error = j.error ?? r.error;
        if (error) throw fail(error);
        return { journeys: (j.data ?? []).map(fromJourneyRow), runs: (r.data ?? []).map(fromJourneyRunRow) };
      },
      async save(journey) {
        check(journeyProblem(journey));
        const { error } = await db.from("coach_journeys").upsert(toJourneyRow(journey, who.coachId));
        if (error) throw fail(error);
      },
      async remove(id) {
        const { error } = await db.from("coach_journeys").delete().eq("id", id);
        if (error) throw fail(error);
      },
      async start(clientId, journeyId, startedOn) {
        const { error } = await db.from("journey_runs").upsert({ journey_id: journeyId, client_id: clientId, coach_id: who.coachId, started_on: startedOn, sent: [] });
        if (error) throw fail(error);
      },
      async stop(clientId, journeyId) {
        const { error } = await db.from("journey_runs").delete().eq("journey_id", journeyId).eq("client_id", clientId);
        if (error) throw fail(error);
      },
    },
    measures: {
      async load(clientId) {
        const id = clientOf(clientId);
        const [m, e] = await Promise.all([
          db.from("client_measures").select("*").eq("client_id", id).maybeSingle<ClientMeasuresRow>(),
          db.from("measure_entries").select("*").eq("client_id", id).order("day").limit(2000).returns<MeasureEntryRow[]>(),
        ]);
        const error = m.error ?? e.error;
        if (error) throw fail(error);
        return { measures: fromClientMeasuresRow(m.data ?? null), entries: (e.data ?? []).map(fromMeasureEntryRow) };
      },
      async setMeasures(clientId, list) {
        for (const x of list) check(measureProblem(x));
        const items = cleanMeasures(list);
        const { error } = items.length ? await db.from("client_measures").upsert(toClientMeasuresRow(items, clientId)) : await db.from("client_measures").delete().eq("client_id", clientId);
        if (error) throw fail(error);
      },
      async log(clientId, e) {
        if (!validMeasureValue(e.value)) throw new Error("Enter a number");
        const { error } = await db.from("measure_entries").upsert({ client_id: clientOf(clientId), measure_id: e.measureId, day: e.day, value: e.value });
        if (error) throw fail(error);
      },
    },
    shelf: {
      async list() {
        const { data, error } = await db.from("coach_shelf").select("*").eq("coach_id", who.coachId).maybeSingle<CoachShelfRow>();
        if (error) throw fail(error);
        return fromShelfRow(data ?? null);
      },
      async save(list) {
        for (const s of list) check(shelfProblem(s));
        const { error } = await db.from("coach_shelf").upsert(toShelfRow(list, who.coachId));
        if (error) throw fail(error);
      },
    },
  };
}

/* ---------- Demo ---------- */

interface DemoState {
  tasks: Record<string, ClientTask[]>;
  templates: TaskTemplate[];
  journeys: Journey[];
  runs: JourneyRun[];
  measures: Record<string, CustomMeasure[]>;
  entries: Record<string, MeasureEntry[]>;
  shelf: ShelfSession[];
}

const KEY = "apex-coaching-v1";
const DEMO_ID = String(DEMO_CLIENT_ID);

function sample(): DemoState {
  const t = today();
  const journey = { ...starterJourney("demo-journey"), on: true, autoNew: true };
  return {
    tasks: { [DEMO_ID]: sampleTasks(t) },
    templates: STARTER_TASK_TEMPLATES.map((x, i) => ({ ...x, id: `starter-${i}` })),
    journeys: [journey],
    runs: [{ journeyId: journey.id, clientId: DEMO_ID, startedOn: addDays(t, -3), sent: ["s1", "s2", "s3", "s4"] }],
    measures: { [DEMO_ID]: sampleMeasures() },
    entries: { [DEMO_ID]: sampleMeasureEntries(t, addDays) },
    shelf: [],
  };
}

function demoState() {
  const read = (): DemoState => {
    try { const raw = localStorage.getItem(KEY); if (raw) return { ...sample(), ...(JSON.parse(raw) as Partial<DemoState>) }; } catch { /* sample */ }
    return sample();
  };
  const write = (s: DemoState) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* this visit only */ } };
  const update = (fn: (s: DemoState) => DemoState) => write(fn(read()));
  return { read, update };
}

export function demoCoaching(side: "coach" | "client"): CoachingApi {
  const st = demoState();
  const idOf = (clientId: string) => (side === "client" ? DEMO_ID : clientId);
  const taskOwner = (s: DemoState, id: string) => Object.keys(s.tasks).find((k) => s.tasks[k]!.some((t) => t.id === id));
  return {
    side,
    live: false,
    tasks: {
      list: async (clientId) => st.read().tasks[idOf(clientId)] ?? [],
      async add(clientId, t) {
        check(taskProblem(t));
        st.update((s) => ({ ...s, tasks: { ...s.tasks, [clientId]: [t, ...(s.tasks[clientId] ?? [])] } }));
      },
      async remove(id) {
        st.update((s) => { const k = taskOwner(s, id); return k ? { ...s, tasks: { ...s.tasks, [k]: s.tasks[k]!.filter((t) => t.id !== id) } } : s; });
      },
      async setDone(id, done) {
        st.update((s) => { const k = taskOwner(s, id); return k ? { ...s, tasks: { ...s.tasks, [k]: setTaskDone(s.tasks[k]!, id, done) } } : s; });
      },
    },
    templates: {
      list: async () => st.read().templates,
      async save(list) { st.update((s) => ({ ...s, templates: cleanTemplates(list) })); },
    },
    journeys: {
      list: async () => { const s = st.read(); return { journeys: s.journeys.map((j) => cleanJourney(j, j.id)!).filter(Boolean), runs: s.runs }; },
      async save(j) {
        check(journeyProblem(j));
        st.update((s) => ({ ...s, journeys: s.journeys.some((x) => x.id === j.id) ? s.journeys.map((x) => (x.id === j.id ? j : x)) : [...s.journeys, j] }));
      },
      async remove(id) { st.update((s) => ({ ...s, journeys: s.journeys.filter((j) => j.id !== id), runs: s.runs.filter((r) => r.journeyId !== id) })); },
      async start(clientId, journeyId, startedOn) {
        st.update((s) => ({ ...s, runs: [...s.runs.filter((r) => !(r.clientId === clientId && r.journeyId === journeyId)), { journeyId, clientId, startedOn, sent: [] }] }));
      },
      async stop(clientId, journeyId) { st.update((s) => ({ ...s, runs: s.runs.filter((r) => !(r.clientId === clientId && r.journeyId === journeyId)) })); },
    },
    measures: {
      load: async (clientId) => { const s = st.read(); const id = idOf(clientId); return { measures: s.measures[id] ?? [], entries: s.entries[id] ?? [] }; },
      async setMeasures(clientId, list) {
        for (const x of list) check(measureProblem(x));
        st.update((s) => ({ ...s, measures: { ...s.measures, [clientId]: cleanMeasures(list) } }));
      },
      async log(clientId, e) {
        if (!validMeasureValue(e.value)) throw new Error("Enter a number");
        const id = idOf(clientId);
        st.update((s) => ({ ...s, entries: { ...s.entries, [id]: putEntry(s.entries[id] ?? [], e) } }));
      },
    },
    shelf: {
      list: async () => cleanShelf(st.read().shelf),
      async save(list) {
        for (const x of list) check(shelfProblem(x));
        st.update((s) => ({ ...s, shelf: cleanShelf(list) }));
      },
    },
  };
}

const Ctx = createContext<CoachingApi | null>(null);
export function CoachingProvider({ value, children }: { value: CoachingApi | null; children: ReactNode }) {
  return createElement(Ctx.Provider, { value }, children);
}
export const useCoaching = () => useContext(Ctx);
