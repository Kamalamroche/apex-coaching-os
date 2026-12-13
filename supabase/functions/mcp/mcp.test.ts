import { describe, expect, it } from "vitest";
import { handle, hashKey, keyFrom, pickClient, type Db } from "./index";

const KEY = "apex_" + "A".repeat(36) + "b9Z1";
const NOW = Date.parse("2026-12-13T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

/** A tiny fake PostgREST: understands eq / in / gte / not.is.null on the rows below. */
function fakeDb(hash: string): Db & { queries: string[] } {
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
    exercises: [{ id: 1, name: "Barbell Back Squat" }],
    workouts: [{ id: "w1", name: "Lower A" }],
    check_ins: [{ client_id: "c1", submitted_at: day(2), weight_kg: 61.2, energy: 4, mood: 4, sleep_hours: 7.5, note: "Good week" }],
    food_entries: [
      { client_id: "c1", day: day(0).slice(0, 10), meal: "breakfast", name: "Oats", kcal: 400, protein_g: 20, carbs_g: 60, fat_g: 8 },
      { client_id: "c1", day: day(0).slice(0, 10), meal: "lunch", name: "Chicken rice", kcal: 600, protein_g: 45, carbs_g: 70, fat_g: 12 },
    ],
    nutrition_targets: [{ client_id: "c1", kcal: 2000, protein_g: 130, carbs_g: 220, fat_g: 60 }],
  };
  const queries: string[] = [];
  return {
    queries,
    async coachForKey(h) { return h === hash ? "coach1" : null; },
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
    expect(list.result.tools.map((t) => t.name)).toEqual(["list_clients", "clients_not_trained", "client_workouts", "client_nutrition", "client_check_ins"]);
    expect(list.result.tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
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
});
