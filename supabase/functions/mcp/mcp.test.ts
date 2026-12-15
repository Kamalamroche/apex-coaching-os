import { describe, expect, it } from "vitest";
import { AI_COMMANDS, fillAiCommand } from "../../../packages/core/src/aiConnect";
import { PROMPTS, fillPrompt, handle, hashKey, keyFrom, pickClient, type Db } from "./index";

const KEY = "apex_" + "A".repeat(36) + "b9Z1";
const NOW = Date.parse("2026-12-13T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

/** A tiny fake PostgREST: understands eq / in / gte / not.is.null on the rows below. */
function fakeDb(hash: string): Db & { queries: string[]; inserted: { table: string; row: Record<string, unknown> }[] } {
  const tables: Record<string, Record<string, unknown>[]> = {
    coach_clients: [
      { coach_id: "coach1", client_id: "c1", status: "active", goal: "Strength", started_at: day(200) },
      { coach_id: "coach1", client_id: "c2", status: "active", goal: null, started_at: day(100) },
      { coach_id: "coach2", client_id: "c9", status: "active", goal: null, started_at: day(100) },
    ],
    profiles: [{ id: "c1", full_name: "Priya Sharma" }, { id: "c2", full_name: "Marcus Bell" }, { id: "c9", full_name: "Other Coach's Client" }],
    sessions: [
      { id: "s1", client_id: "c1", workout_id: "w1", started_at: day(1), finished_at: day(1).replace(/:00\.000Z$/, ":00.000Z"), session_rpe: 7, note: null },
      { id: "s2", client_id: "c2", workout_id: null, started_at: day(10), finished_at: day(10), session_rpe: null, note: "Tired" },
      { id: "s9", client_id: "c9", workout_id: null, started_at: day(1), finished_at: day(1), session_rpe: null, note: null },
    ],
    logged_sets: [
      { session_id: "s1", exercise_id: 1, set_index: 0, load_kg: 60, reps: 5, seconds: null, rpe: 8 },
      { session_id: "s1", exercise_id: 1, set_index: 1, load_kg: 60, reps: 5, seconds: null, rpe: 8.5 },
    ],
    exercises: [
      { id: 1, name: "Barbell Back Squat", aliases: ["back squat"], pattern: "squat", body_area: "legs", equipment: "barbell", owner_coach_id: null },
      { id: 2, name: "Rowing Machine", aliases: ["row erg"], pattern: "conditioning", body_area: "full body", equipment: "rower", owner_coach_id: null },
      { id: 3, name: "Goblet Squat", aliases: [], pattern: "squat", body_area: "legs", equipment: "kettlebell", owner_coach_id: null },
    ],
    programs: [{ id: "p1", coach_id: "coach1", client_id: "c1", name: "Strength block", weeks: 8, current_version: 2, created_at: day(50) }],
    program_versions: [{ id: "v2", program_id: "p1", version: 2 }],
    workouts: [{ id: "w1", program_version_id: "v2", name: "Lower A", week: 1, day_index: 0 }],
    workout_items: [
      { workout_id: "w1", position: 0, group_label: "A", exercise_id: 1, sets: 4, reps: "6", load_kg: 60, target_rpe: 8, rest_seconds: 150, notes: null },
      { workout_id: "w1", position: 1, group_label: "B", exercise_id: 2, sets: 1, reps: "2000m", load_kg: null, target_rpe: null, rest_seconds: 0, notes: null },
    ],
    check_ins: [{ client_id: "c1", submitted_at: day(2), weight_kg: 61.2, energy: 4, mood: 4, sleep_hours: 7.5, note: "Good week" }],
    food_entries: [
      { client_id: "c1", day: day(0).slice(0, 10), meal: "breakfast", name: "Oats", kcal: 400, protein_g: 20, carbs_g: 60, fat_g: 8 },
      { client_id: "c1", day: day(0).slice(0, 10), meal: "lunch", name: "Chicken rice", kcal: 600, protein_g: 45, carbs_g: 70, fat_g: 12 },
    ],
    nutrition_targets: [{ client_id: "c1", kcal: 2000, protein_g: 130, carbs_g: 220, fat_g: 60 }],
  };
  const queries: string[] = [];
  const inserted: { table: string; row: Record<string, unknown> }[] = [];
  return {
    queries, inserted,
    async coachForKey(h) { return h === hash ? { coachId: "coach1", label: "Claude" } : null; },
    async insert<T>(table: string, row: Record<string, unknown>) { inserted.push({ table, row }); return row as T; },
    async get<T>(table: string, query: string) {
      queries.push(`${table}?${query}`);
      let rows = tables[table] ?? [];
      for (const part of query.split("&")) {
        const [col, cond] = [part.slice(0, part.indexOf("=")), part.slice(part.indexOf("=") + 1)];
        if (["select", "order", "limit"].includes(col)) continue;
        if (cond.startsWith("eq.")) rows = rows.filter((r) => String(r[col]) === decodeURIComponent(cond.slice(3)));
        else if (cond.startsWith("in.(")) { const set = cond.slice(4, -1).split(",").map(decodeURIComponent); rows = rows.filter((r) => set.includes(String(r[col]))); }
        else if (cond.startsWith("gte.")) rows = rows.filter((r) => String(r[col]) >= cond.slice(4));
        else if (cond === "not.is.null") rows = rows.filter((r) => r[col] != null);
      }
      return rows as T[];
    },
  };
}

const rpc = (body: unknown, key = KEY) => new Request(`https://x.supabase.co/functions/v1/mcp/${key}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (db: Db, name: string, args: Record<string, unknown> = {}) => {
  const res = await handle(rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }), db, NOW);
  const out = await res.json() as { result: { structuredContent: Record<string, unknown>; isError: boolean } };
  return out.result;
};

describe("APEX MCP connector", () => {
  it("reads the key from the path or a bearer header", () => {
    expect(keyFrom(new Request(`https://x/functions/v1/mcp/${KEY}`))).toBe(KEY);
    expect(keyFrom(new Request("https://x/mcp", { headers: { Authorization: `Bearer ${KEY}` } }))).toBe(KEY);
    expect(keyFrom(new Request("https://x/mcp/nope"))).toBeNull();
  });

  it("refuses an unknown key and answers the handshake for a good one", async () => {
    const db = fakeDb(await hashKey(KEY));
    const bad = await handle(rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, "apex_" + "x".repeat(40)), db, NOW);
    expect(bad.status).toBe(401);
    const res = await handle(rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }), db, NOW);
    const out = await res.json() as { result: { protocolVersion: string; capabilities: { tools: unknown } } };
    expect(out.result.protocolVersion).toBe("2025-03-26");
    expect(out.result.capabilities.tools).toBeTruthy();
    const note = await handle(rpc({ jsonrpc: "2.0", method: "notifications/initialized" }), db, NOW);
    expect(note.status).toBe(202);
    const list = await (await handle(rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }), db, NOW)).json() as { result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(["list_clients", "clients_not_trained", "client_workouts", "client_nutrition", "client_check_ins", "coach_today", "client_overview", "client_programme", "search_exercises", "create_programme_draft", "propose_programme_change"]);
    // Only the two draft tools write, and neither touches a client's programme.
    expect(list.result.tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name)).toEqual(["create_programme_draft", "propose_programme_change"]);
  });

  it("only ever shows the key owner's own clients", async () => {
    const db = fakeDb(await hashKey(KEY));
    const r = await call(db, "list_clients");
    const clients = r.structuredContent.clients as { name: string; workouts_last_7_days: number; last_check_in: string | null }[];
    expect(clients.map((c) => c.name)).toEqual(["Marcus Bell", "Priya Sharma"]);
    expect(clients[1]!.workouts_last_7_days).toBe(1);
    expect(clients[1]!.last_check_in).toBe(day(2).slice(0, 10));
    expect((await call(db, "client_workouts", { client: "Other" })).isError).toBe(true);
    expect(db.queries.some((q) => q.includes("c9"))).toBe(false);
  });

  it("answers 'who hasn't trained in 7 days' and 'how did Priya do'", async () => {
    const db = fakeDb(await hashKey(KEY));
    const quiet = (await call(db, "clients_not_trained", { days: 7 })).structuredContent.not_trained as { name: string; days_since: number }[];
    expect(quiet).toEqual([{ name: "Marcus Bell", last_workout: day(10).slice(0, 10), days_since: 10 }]);
    const w = (await call(db, "client_workouts", { client: "priya" })).structuredContent as { workouts: { workout: string; volume_kg: number; exercises: { name: string; sets: string[] }[] }[] };
    expect(w.workouts[0]!.workout).toBe("Lower A");
    expect(w.workouts[0]!.volume_kg).toBe(600);
    expect(w.workouts[0]!.exercises[0]).toEqual({ name: "Barbell Back Squat", sets: ["60 kg × 5 reps × RPE 8", "60 kg × 5 reps × RPE 8.5"] });
    const food = (await call(db, "client_nutrition", { client: "Priya Sharma" })).structuredContent as { daily: { kcal: number; protein_vs_target_pct: number }[] };
    expect(food.daily[0]).toMatchObject({ kcal: 1000, protein_vs_target_pct: 50 });
    const ci = (await call(db, "client_check_ins", { client: "Priya" })).structuredContent as { check_ins: { weight_kg: number; note: string }[] };
    expect(ci.check_ins[0]).toMatchObject({ weight_kg: 61.2, note: "Good week" });
  });

  it("asks for a fuller name when two clients match", () => {
    const cs = [{ id: "a", name: "Sam Hill", status: "active", goal: null, started_at: "" }, { id: "b", name: "Sam Ode", status: "active", goal: null, started_at: "" }];
    expect(typeof pickClient(cs, "sam")).toBe("string");
    expect(pickClient(cs, "sam ode")).toMatchObject({ id: "b" });
  });

  it("reads the current programme as APEX text and searches the library", async () => {
    const db = fakeDb(await hashKey(KEY));
    const p = (await call(db, "client_programme", { client: "Priya" })).structuredContent as { as_text: string; sessions: number };
    expect(p.sessions).toBe(1);
    expect(p.as_text).toBe("Strength block\nWeek 1\nMonday – Lower A\nA) Barbell Back Squat 4 x 6 @ 60kg RPE 8, rest 150s\nB) Rowing Machine 1 x 2000m, rest 0s");
    const s1 = (await call(db, "search_exercises", { query: "squat" })).structuredContent as { exercises: { name: string }[] };
    expect(s1.exercises.map((e) => e.name)).toEqual(["Barbell Back Squat", "Goblet Squat"]);
    const s2 = (await call(db, "search_exercises", { query: "row erg" })).structuredContent as { exercises: { name: string }[] };
    expect(s2.exercises.map((e) => e.name)).toEqual(["Rowing Machine"]);
  });

  it("saves a mixed programme only as a draft for the coach", async () => {
    const db = fakeDb(await hashKey(KEY));
    const text = "Hybrid block\nDay 1 – Lower\nA) Back squat 4 x 6 @ 80kg\nDay 3 – Engine\nA) Rowing 4 x 500m, rest 90s\nB) Bike 1 x 20 min";
    const r = await call(db, "create_programme_draft", { name: "Hybrid block", programme: text, client: "Priya", note: "Two strength, one engine day" });
    expect(r.isError).toBe(false);
    expect(r.structuredContent).toMatchObject({ saved: true, for_client: "Priya Sharma", exercise_lines: 3 });
    expect(db.inserted).toEqual([{ table: "coach_ai_drafts", row: { coach_id: "coach1", client_id: "c1", name: "Hybrid block", body: text, note: "Two strength, one engine day", source: "Claude" } }]);
    // No exercises, or a client who isn't theirs: nothing saved.
    expect((await call(db, "create_programme_draft", { name: "x", programme: "Just do some running" })).isError).toBe(true);
    expect((await call(db, "create_programme_draft", { name: "x", programme: text, client: "Other" })).isError).toBe(true);
    expect(db.inserted).toHaveLength(1);
  });
  it("plans the coach's day and gives a one-page client overview", async () => {
    const db = fakeDb(await hashKey(KEY));
    const t = (await call(db, "coach_today")).structuredContent as Record<string, unknown>;
    expect(t.not_trained).toEqual([{ name: "Marcus Bell", last_workout: day(10).slice(0, 10), days_since: 10 }]);
    expect(t.new_check_ins).toEqual([expect.objectContaining({ name: "Priya Sharma", energy: 4, flags: [] })]);
    expect(t.programmes_ending).toEqual([{ name: "Priya Sharma", programme: "Strength block", days_left: 6 }]);
    expect(t.no_programme).toEqual(["Marcus Bell"]);
    const o = (await call(db, "client_overview", { client: "Priya" })).structuredContent as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(o.programme).toMatchObject({ name: "Strength block", week_now: 8, days_left: 6 });
    expect(o.training.workouts_per_week_last_4).toEqual([1, 0, 0, 0]);
    expect(o.best_lifts_90_days).toEqual([{ exercise: "Barbell Back Squat", best_set: "60 kg × 5", estimated_1rm_kg: 70, date: day(1).slice(0, 10) }]);
    expect(o.nutrition_7_days).toMatchObject({ days_logged: 1, average_kcal: 1000, average_protein_g: 65 });
    expect(db.queries.some((q) => q.includes("c9"))).toBe(false);
  });

  it("saves a change to the current programme as a draft the coach checks", async () => {
    const db = fakeDb(await hashKey(KEY));
    const text = "Strength block\nWeek 1\nMonday – Lower A\nA) Box squat 4 x 6 @ 50kg, rest 150s\nB) Rowing Machine 1 x 2000m";
    const r = await call(db, "propose_programme_change", { client: "Priya", changes: "Back squat to box squat for her knee", programme: text });
    expect(r.structuredContent).toMatchObject({ saved: true, client: "Priya Sharma", programme: "Strength block" });
    expect(db.inserted[0]!.row).toMatchObject({ client_id: "c1", name: "Strength block", note: "Changes: Back squat to box squat for her knee" });
    // Marcus has no programme to change.
    expect((await call(db, "propose_programme_change", { client: "Marcus", changes: "x", programme: text })).isError).toBe(true);
  });

  it("offers ready-made commands, the same as the app shows", async () => {
    expect(PROMPTS).toEqual(AI_COMMANDS);
    const db = fakeDb(await hashKey(KEY));
    const rpc = async (method: string, params: Record<string, unknown> = {}) =>
      (await (await handle(new Request(`https://x.supabase.co/functions/v1/mcp/${KEY}`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), db, NOW)).json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const list = await rpc("prompts/list");
    expect(list.result.prompts.map((p: { name: string }) => p.name)).toContain("change_programme");
    const got = await rpc("prompts/get", { name: "weekly_review", arguments: {} });
    expect(got.result.messages[0].content.text).toContain("last 7 days for every active client:");
    expect((await rpc("prompts/get", { name: "change_programme", arguments: { client: "Priya" } })).error.message).toBe("Missing: change");
    const filled = fillPrompt(PROMPTS[1]!.template, { client: "Priya" });
    expect(filled).toContain("last 7 days for Priya:");
    expect(fillAiCommand(AI_COMMANDS[1]!, { client: "Priya" })).toBe(filled);
  });
});
