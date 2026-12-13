// APEX connector for ChatGPT and Claude (Model Context Protocol, Streamable HTTP, stateless JSON).
// One file with no packages, so it can be pasted into the Supabase dashboard function editor.
//
// The coach makes a personal key in APEX (Business › ChatGPT and Claude) and pastes the address
//   https://<project>.supabase.co/functions/v1/mcp/<key>
// into their assistant. The key may also come as "Authorization: Bearer <key>".
// Reading is limited to that coach's own clients (coach_clients). The only thing it can write is a
// programme DRAFT (coach_ai_drafts): nothing reaches a client until the coach checks it in Builder and accepts.
// Deploy with "Verify JWT" switched off: assistants don't carry a Supabase sign-in.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

// deno-lint-ignore no-explicit-any
declare const Deno: any;

export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER = { name: "apex-coaching", title: "APEX Coaching", version: "1.0.0" };
const DAY = 86_400_000;

/* ---------- Data access (injected so it can be tested) ---------- */

/** Reads rows from a table through PostgREST, e.g. get("sessions", "client_id=in.(…)&select=…"). */
export type Get = <T = Record<string, unknown>>(table: string, query: string) => Promise<T[]>;

export interface Db {
  get: Get;
  /** Adds one row and returns it. */
  insert<T = Record<string, unknown>>(table: string, row: Record<string, unknown>): Promise<T>;
  /** The coach behind a key hash (and the key's name), or null when unknown or switched off. Marks the key as used. */
  coachForKey(hash: string): Promise<{ coachId: string; label: string } | null>;
}

/** Who is calling: the coach, and the name they gave the key ("Claude", "ChatGPT"). */
export interface Caller { coachId: string; label: string }

const inList = (ids: (string | number)[]) => `in.(${ids.map((i) => encodeURIComponent(String(i))).join(",")})`;
const iso = (ms: number) => new Date(ms).toISOString();
const dayOf = (ms: number) => iso(ms).slice(0, 10);
const round1 = (n: number) => Math.round(n * 10) / 10;

export async function hashKey(key: string): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The key from the path (/mcp/<key>, /functions/v1/mcp/<key>) or a bearer header. */
export function keyFrom(req: Request): string | null {
  const path = new URL(req.url).pathname;
  const m = path.match(/\/mcp\/(apex_[A-Za-z0-9]{40})\/?$/);
  if (m) return m[1]!;
  const auth = req.headers.get("Authorization") ?? "";
  const b = auth.match(/^Bearer\s+(apex_[A-Za-z0-9]{40})$/);
  return b ? b[1]! : null;
}

/* ---------- Tools ---------- */

interface Client { id: string; name: string; status: string; goal: string | null; started_at: string }
interface Session { id: string; client_id: string; workout_id: string | null; started_at: string; finished_at: string | null; session_rpe: number | null; note: string | null }

async function clientsOf(db: Db, coachId: string, includeEnded = false): Promise<Client[]> {
  const links = await db.get<{ client_id: string; status: string; goal: string | null; started_at: string }>(
    "coach_clients", `coach_id=eq.${coachId}&select=client_id,status,goal,started_at`);
  const keep = links.filter((l) => includeEnded || l.status === "active" || l.status === "paused");
  if (!keep.length) return [];
  const people = await db.get<{ id: string; full_name: string }>("profiles", `id=${inList(keep.map((l) => l.client_id))}&select=id,full_name`);
  const name = new Map(people.map((p) => [p.id, p.full_name]));
  return keep.map((l) => ({ id: l.client_id, name: name.get(l.client_id) ?? "Client", status: l.status, goal: l.goal, started_at: l.started_at }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Finds one of the coach's clients by id or by (part of) their name. */
export function pickClient(clients: Client[], who: unknown): Client | string {
  const q = String(who ?? "").trim().toLowerCase();
  if (!q) return "Say which client, by name.";
  const exact = clients.find((c) => c.id === q || c.name.toLowerCase() === q);
  if (exact) return exact;
  const hits = clients.filter((c) => c.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || c.name.toLowerCase().includes(q));
  if (hits.length === 1) return hits[0]!;
  if (hits.length > 1) return `More than one client matches "${who}": ${hits.map((c) => c.name).join(", ")}. Use the full name.`;
  return `No client called "${who}". Your clients: ${clients.map((c) => c.name).join(", ") || "none yet"}.`;
}

const days = (v: unknown, def: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : def;
};

async function finishedSessions(db: Db, clientIds: string[], sinceMs: number): Promise<Session[]> {
  if (!clientIds.length) return [];
  return db.get<Session>("sessions",
    `client_id=${inList(clientIds)}&finished_at=not.is.null&started_at=gte.${iso(sinceMs)}&select=id,client_id,workout_id,started_at,finished_at,session_rpe,note&order=started_at.desc&limit=2000`);
}

export async function listClients(db: Db, coachId: string, now: number) {
  const clients = await clientsOf(db, coachId);
  const ids = clients.map((c) => c.id);
  const sessions = await finishedSessions(db, ids, now - 90 * DAY);
  const checkIns = ids.length ? await db.get<{ client_id: string; submitted_at: string }>("check_ins",
    `client_id=${inList(ids)}&submitted_at=gte.${iso(now - 90 * DAY)}&select=client_id,submitted_at&order=submitted_at.desc&limit=2000`) : [];
  return {
    clients: clients.map((c) => {
      const mine = sessions.filter((s) => s.client_id === c.id);
      return {
        id: c.id, name: c.name, status: c.status, goal: c.goal, coached_since: c.started_at.slice(0, 10),
        last_workout: mine[0]?.started_at.slice(0, 10) ?? null,
        workouts_last_7_days: mine.filter((s) => Date.parse(s.started_at) >= now - 7 * DAY).length,
        workouts_last_28_days: mine.filter((s) => Date.parse(s.started_at) >= now - 28 * DAY).length,
        last_check_in: checkIns.find((k) => k.client_id === c.id)?.submitted_at.slice(0, 10) ?? null,
      };
    }),
    note: "Workouts count finished sessions. Data from the last 90 days.",
  };
}

export async function clientsNotTrained(db: Db, coachId: string, args: Record<string, unknown>, now: number) {
  const n = days(args.days, 7, 90);
  const clients = (await clientsOf(db, coachId)).filter((c) => c.status === "active");
  const sessions = await finishedSessions(db, clients.map((c) => c.id), now - 120 * DAY);
  const rows = clients.map((c) => {
    const last = sessions.find((s) => s.client_id === c.id)?.started_at ?? null;
    return { name: c.name, last_workout: last?.slice(0, 10) ?? null, days_since: last ? Math.floor((now - Date.parse(last)) / DAY) : null };
  }).filter((r) => r.days_since === null || r.days_since >= n)
    .sort((a, b) => (b.days_since ?? 9999) - (a.days_since ?? 9999));
  return { days: n, active_clients: clients.length, not_trained: rows, note: "days_since null means no finished workout in the last 120 days." };
}

export async function clientWorkouts(db: Db, coachId: string, args: Record<string, unknown>, now: number) {
  const c = pickClient(await clientsOf(db, coachId, true), args.client);
  if (typeof c === "string") return { error: c };
  const n = days(args.days, 14, 90);
  const sessions = (await finishedSessions(db, [c.id], now - n * DAY)).slice(0, 60);
  const sets = sessions.length ? await db.get<{ session_id: string; exercise_id: number; set_index: number; load_kg: number | null; reps: number | null; seconds: number | null; rpe: number | null }>(
    "logged_sets", `session_id=${inList(sessions.map((s) => s.id))}&select=session_id,exercise_id,set_index,load_kg,reps,seconds,rpe&order=set_index.asc&limit=5000`) : [];
  const exIds = [...new Set(sets.map((s) => s.exercise_id))];
  const exercises = exIds.length ? await db.get<{ id: number; name: string }>("exercises", `id=${inList(exIds)}&select=id,name`) : [];
  const exName = new Map(exercises.map((e) => [e.id, e.name]));
  const wIds = [...new Set(sessions.map((s) => s.workout_id).filter((w): w is string => !!w))];
  const workouts = wIds.length ? await db.get<{ id: string; name: string }>("workouts", `id=${inList(wIds)}&select=id,name`) : [];
  const wName = new Map(workouts.map((w) => [w.id, w.name]));
  return {
    client: c.name, days: n, finished_workouts: sessions.length,
    workouts: sessions.map((s) => {
      const mine = sets.filter((x) => x.session_id === s.id);
      const byEx = new Map<number, typeof mine>();
      for (const x of mine) byEx.set(x.exercise_id, [...(byEx.get(x.exercise_id) ?? []), x]);
      const volume = mine.reduce((v, x) => v + (Number(x.load_kg) || 0) * (x.reps ?? 0), 0);
      return {
        date: s.started_at.slice(0, 10),
        workout: s.workout_id ? wName.get(s.workout_id) ?? "Workout" : "Own session",
        minutes: s.finished_at ? Math.max(0, Math.round((Date.parse(s.finished_at) - Date.parse(s.started_at)) / 60000)) : null,
        session_rpe: s.session_rpe, note: s.note, volume_kg: Math.round(volume),
        exercises: [...byEx.entries()].map(([id, xs]) => ({
          name: exName.get(id) ?? `Exercise ${id}`,
          sets: xs.map((x) => [x.load_kg != null ? `${Number(x.load_kg)} kg` : null, x.reps != null ? `${x.reps} reps` : null, x.seconds != null ? `${x.seconds}s` : null, x.rpe != null ? `RPE ${Number(x.rpe)}` : null].filter(Boolean).join(" × ")),
        })),
      };
    }),
  };
}

export async function clientNutrition(db: Db, coachId: string, args: Record<string, unknown>, now: number) {
  const c = pickClient(await clientsOf(db, coachId, true), args.client);
  if (typeof c === "string") return { error: c };
  const n = days(args.days, 7, 60);
  const from = dayOf(now - (n - 1) * DAY);
  const [food, targets] = await Promise.all([
    db.get<{ day: string; meal: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number }>(
      "food_entries", `client_id=eq.${c.id}&day=gte.${from}&select=day,meal,name,kcal,protein_g,carbs_g,fat_g&order=day.desc&limit=3000`),
    db.get<{ kcal: number; protein_g: number; carbs_g: number; fat_g: number }>("nutrition_targets", `client_id=eq.${c.id}&select=kcal,protein_g,carbs_g,fat_g`),
  ]);
  const byDay = new Map<string, typeof food>();
  for (const f of food) byDay.set(f.day, [...(byDay.get(f.day) ?? []), f]);
  const sum = (xs: typeof food, k: "kcal" | "protein_g" | "carbs_g" | "fat_g") => round1(xs.reduce((v, x) => v + (Number(x[k]) || 0), 0));
  const t = targets[0] ?? null;
  return {
    client: c.name, days: n, days_logged: byDay.size,
    targets: t ? { kcal: t.kcal, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g } : null,
    daily: [...byDay.entries()].map(([day, xs]) => ({
      day, kcal: sum(xs, "kcal"), protein_g: sum(xs, "protein_g"), carbs_g: sum(xs, "carbs_g"), fat_g: sum(xs, "fat_g"),
      ...(t ? { kcal_vs_target_pct: t.kcal ? Math.round((sum(xs, "kcal") / t.kcal) * 100) : null, protein_vs_target_pct: t.protein_g ? Math.round((sum(xs, "protein_g") / t.protein_g) * 100) : null } : {}),
      foods: args.include_foods ? xs.map((x) => `${x.meal}: ${x.name} (${x.kcal} kcal)`) : undefined,
    })),
  };
}

export async function clientCheckIns(db: Db, coachId: string, args: Record<string, unknown>, now: number) {
  const c = pickClient(await clientsOf(db, coachId, true), args.client);
  if (typeof c === "string") return { error: c };
  const n = days(args.days, 28, 180);
  const rows = await db.get<{ submitted_at: string; weight_kg: number | null; energy: number | null; mood: number | null; sleep_hours: number | null; note: string | null }>(
    "check_ins", `client_id=eq.${c.id}&submitted_at=gte.${iso(now - n * DAY)}&select=submitted_at,weight_kg,energy,mood,sleep_hours,note&order=submitted_at.desc&limit=200`);
  return {
    client: c.name, days: n, scales: "energy and mood are 1 (low) to 5 (high)",
    check_ins: rows.map((r) => ({ date: r.submitted_at.slice(0, 10), weight_kg: r.weight_kg != null ? Number(r.weight_kg) : null, energy: r.energy, mood: r.mood, sleep_hours: r.sleep_hours != null ? Number(r.sleep_hours) : null, note: r.note })),
  };
}

/* ---------- Programmes ---------- */

export const PROGRAMME_FORMAT = [
  "Write the programme as plain text, one exercise per line, the way APEX reads it:",
  "Programme name on the first line, then \"Week 1\", then day headings such as \"Day 1 – Lower strength\" or \"Monday – Run\".",
  "Exercise lines: \"A) Back squat 4 x 6-8 @ 80kg RPE 8, rest 2 min\", supersets \"B1) …\" and \"B2) …\", holds \"Plank 3 x 40s\".",
  "Cardio by distance or time: \"Treadmill run 1 x 5km\", \"Rowing 4 x 500m, rest 90s\", \"Bike 1 x 20 min\". Mobility: \"Pigeon stretch 2 x 60s each side\".",
  "Mixed programmes are welcome: strength, conditioning, cardio and mobility days in the same week. Weights in kg.",
  "Write \"Week 2\" etc. only when weeks differ; otherwise the coach repeats or progresses week 1 in APEX.",
].join(" ");

interface ExRow { id: number; name: string; aliases: string[] | null; pattern: string; body_area: string; equipment: string; owner_coach_id: string | null }

export async function searchExercises(db: Db, coachId: string, args: Record<string, unknown>) {
  const q = String(args.query ?? "").trim().toLowerCase();
  const limit = Math.min(50, Math.max(1, Math.round(Number(args.limit) || 15)));
  const rows = await db.get<ExRow>("exercises", `or=(owner_coach_id.is.null,owner_coach_id.eq.${coachId})&select=id,name,aliases,pattern,body_area,equipment,owner_coach_id&limit=5000`);
  const words = q.split(/\s+/).filter(Boolean);
  const hay = (e: ExRow) => [e.name, ...(e.aliases ?? []), e.pattern, e.body_area, e.equipment].join(" ").toLowerCase();
  const hits = rows.filter((e) => words.every((w) => hay(e).includes(w)))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name));
  return {
    query: q, total: hits.length,
    exercises: hits.slice(0, limit).map((e) => ({ name: e.name, pattern: e.pattern, body_area: e.body_area, equipment: e.equipment, ...(e.owner_coach_id ? { coach_own: true } : {}) })),
  };
}

const fmtLine = (it: { group_label: string; sets: number; reps: string; load_kg: number | null; target_rpe: number | null; rest_seconds: number; notes: string | null }, name: string) =>
  `${it.group_label}) ${name} ${it.sets} x ${it.reps}${it.load_kg ? ` @ ${Number(it.load_kg)}kg` : ""}${it.target_rpe ? ` RPE ${Number(it.target_rpe)}` : ""}, rest ${it.rest_seconds}s${it.notes ? ` (${it.notes})` : ""}`;
const DAY_WORDS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function clientProgramme(db: Db, coachId: string, args: Record<string, unknown>) {
  const c = pickClient(await clientsOf(db, coachId, true), args.client);
  if (typeof c === "string") return { error: c };
  const progs = await db.get<{ id: string; name: string; weeks: number; current_version: number }>("programs", `client_id=eq.${c.id}&coach_id=eq.${coachId}&select=id,name,weeks,current_version&order=created_at.desc&limit=1`);
  const prog = progs[0];
  if (!prog) return { client: c.name, programme: null, note: "No programme yet." };
  const versions = await db.get<{ id: string }>("program_versions", `program_id=eq.${prog.id}&version=eq.${prog.current_version}&select=id`);
  const workouts = versions[0] ? await db.get<{ id: string; name: string; week: number; day_index: number }>("workouts", `program_version_id=eq.${versions[0].id}&select=id,name,week,day_index&order=week.asc,day_index.asc`) : [];
  const items = workouts.length ? await db.get<{ workout_id: string; position: number; group_label: string; exercise_id: number; sets: number; reps: string; load_kg: number | null; target_rpe: number | null; rest_seconds: number; notes: string | null }>(
    "workout_items", `workout_id=${inList(workouts.map((w) => w.id))}&select=workout_id,position,group_label,exercise_id,sets,reps,load_kg,target_rpe,rest_seconds,notes&order=position.asc&limit=5000`) : [];
  const exIds = [...new Set(items.map((i) => i.exercise_id))];
  const exs = exIds.length ? await db.get<{ id: number; name: string }>("exercises", `id=${inList(exIds)}&select=id,name`) : [];
  const exName = new Map(exs.map((e) => [e.id, e.name]));
  const lines: string[] = [prog.name];
  let week = 0;
  for (const w of workouts) {
    if (w.week !== week) { week = w.week; lines.push(`Week ${week}`); }
    lines.push(`${DAY_WORDS[w.day_index] ?? `Day ${w.day_index + 1}`} – ${w.name}`);
    for (const it of items.filter((i) => i.workout_id === w.id)) lines.push(fmtLine(it, exName.get(it.exercise_id) ?? `Exercise ${it.exercise_id}`));
  }
  return { client: c.name, programme: prog.name, weeks: prog.weeks, sessions: workouts.length, as_text: lines.join("\n") };
}

export async function createProgrammeDraft(db: Db, who: Caller, args: Record<string, unknown>) {
  const name = String(args.name ?? "").trim().slice(0, 120);
  const body = String(args.programme ?? "").trim();
  const note = args.note ? String(args.note).trim().slice(0, 2000) : null;
  if (!name) return { error: "Give the programme a name." };
  if (!body) return { error: "programme is empty. " + PROGRAMME_FORMAT };
  if (body.length > 30000) return { error: "That programme is too long (over 30,000 characters). Split it into blocks." };
  const exerciseLines = body.split("\n").filter((l) => /\d\s*(?:x|×|sets?)\s*\d/i.test(l)).length;
  if (!exerciseLines) return { error: "No exercise lines found. " + PROGRAMME_FORMAT };
  let clientId: string | null = null;
  let clientName: string | null = null;
  if (args.client) {
    const c = pickClient(await clientsOf(db, who.coachId, true), args.client);
    if (typeof c === "string") return { error: c };
    clientId = c.id; clientName = c.name;
  }
  await db.insert("coach_ai_drafts", { coach_id: who.coachId, client_id: clientId, name, body, note, source: who.label.slice(0, 60) || "AI assistant" });
  return {
    saved: true, name, for_client: clientName, exercise_lines: exerciseLines,
    next: `Saved as a draft in APEX › Builder › Drafts from ${who.label || "your AI assistant"}. The coach checks every line and accepts it before anything reaches ${clientName ?? "a client"}.`,
  };
}

const clientArg = { client: { type: "string", description: "The client's name (first name is enough when it's unique) or id." } };
const daysArg = (def: number, max: number) => ({ days: { type: "integer", minimum: 1, maximum: max, description: `How many days back. Default ${def}.` } });
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  { name: "list_clients", title: "List clients", description: "The coach's current clients with goal, last finished workout, workouts in the last 7 and 28 days, and last check-in date.", inputSchema: { type: "object", properties: {} }, annotations: readOnly },
  { name: "clients_not_trained", title: "Clients who haven't trained", description: "Active clients with no finished workout in the last N days (default 7), longest gap first.", inputSchema: { type: "object", properties: daysArg(7, 90) }, annotations: readOnly },
  { name: "client_workouts", title: "Completed workouts", description: "One client's finished workouts: date, workout name, minutes, session RPE, volume and every set (kg, reps, seconds, RPE).", inputSchema: { type: "object", properties: { ...clientArg, ...daysArg(14, 90) }, required: ["client"] }, annotations: readOnly },
  { name: "client_nutrition", title: "Nutrition logs", description: "One client's logged food per day (calories, protein, carbs, fat) against their targets.", inputSchema: { type: "object", properties: { ...clientArg, ...daysArg(7, 60), include_foods: { type: "boolean", description: "Also list each food logged." } }, required: ["client"] }, annotations: readOnly },
  { name: "client_check_ins", title: "Check-ins", description: "One client's check-ins: weight, energy, mood, sleep and their note.", inputSchema: { type: "object", properties: { ...clientArg, ...daysArg(28, 180) }, required: ["client"] }, annotations: readOnly },
  { name: "client_programme", title: "Current programme", description: "One client's current programme from APEX, every day and exercise, also as text in the APEX programme format.", inputSchema: { type: "object", properties: clientArg, required: ["client"] }, annotations: readOnly },
  { name: "search_exercises", title: "Search the exercise library", description: "Finds exercises in the APEX library (and the coach's own) by name, muscle area, pattern or equipment, so programme drafts use names APEX recognises.", inputSchema: { type: "object", properties: { query: { type: "string", description: "e.g. \"squat\", \"kettlebell\", \"row machine\", \"hip mobility\"." }, limit: { type: "integer", minimum: 1, maximum: 50 } }, required: ["query"] }, annotations: readOnly },
  {
    name: "create_programme_draft", title: "Save a programme draft for the coach",
    description: "Saves a programme (strength, cardio, mobility or mixed) as a DRAFT in the coach's APEX Builder. It does not reach any client: the coach opens it, checks every exercise match and accepts it. " + PROGRAMME_FORMAT,
    inputSchema: { type: "object", properties: {
      name: { type: "string", description: "Programme name, e.g. \"Hybrid block 1\"." },
      programme: { type: "string", description: "The whole programme as text in the APEX format described above." },
      client: { type: "string", description: "Optional: which client it is for (name)." },
      note: { type: "string", description: "Optional: a short note for the coach on the thinking behind it." },
    }, required: ["name", "programme"] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
] as const;

type ToolFn = (db: Db, who: Caller, args: Record<string, unknown>, now: number) => Promise<unknown>;
const RUN: Record<string, ToolFn> = {
  list_clients: (db, w, _a, now) => listClients(db, w.coachId, now),
  clients_not_trained: (db, w, a, now) => clientsNotTrained(db, w.coachId, a, now),
  client_workouts: (db, w, a, now) => clientWorkouts(db, w.coachId, a, now),
  client_nutrition: (db, w, a, now) => clientNutrition(db, w.coachId, a, now),
  client_check_ins: (db, w, a, now) => clientCheckIns(db, w.coachId, a, now),
  client_programme: (db, w, a) => clientProgramme(db, w.coachId, a),
  search_exercises: (db, w, a) => searchExercises(db, w.coachId, a),
  create_programme_draft: (db, w, a) => createProgrammeDraft(db, w, a),
};

/* ---------- JSON-RPC ---------- */

interface RpcMsg { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
const ok = (id: RpcMsg["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: RpcMsg["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function answer(msg: RpcMsg, db: Db, who: Caller, now = Date.now()): Promise<unknown | null> {
  if (!msg || typeof msg.method !== "string") return fail(msg?.id, -32600, "Invalid request");
  if (msg.id === undefined || msg.id === null) return null; // a notification: nothing to send back
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return ok(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: "One personal trainer's APEX clients: read their finished workouts, food logs, check-ins and current programme, and write programme DRAFTS for the trainer. Start with list_clients. Weights are in kg. The trainer designs and approves the training: a draft never reaches a client until the trainer checks and accepts it in APEX. Use search_exercises so exercise names match the APEX library.",
      });
    }
    case "ping": return ok(msg.id, {});
    case "tools/list": return ok(msg.id, { tools: TOOLS });
    case "resources/list": return ok(msg.id, { resources: [] });
    case "prompts/list": return ok(msg.id, { prompts: [] });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const fn = RUN[name];
      if (!fn) return fail(msg.id, -32602, `Unknown tool: ${name}`);
      try {
        const data = await fn(db, who, (msg.params?.arguments ?? {}) as Record<string, unknown>, now);
        const isError = !!(data && typeof data === "object" && "error" in data);
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(data, null, 1) }], structuredContent: data, isError });
      } catch (e) {
        return ok(msg.id, { content: [{ type: "text", text: `Couldn't read that: ${e instanceof Error ? e.message : String(e)}` }], isError: true });
      }
    }
    default: return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-protocol-version, mcp-session-id",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export async function handle(req: Request, db: Db, now = Date.now()): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // Stateless server: no event stream to open and no session to end.
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { ...cors, Allow: "POST" } });
  const key = keyFrom(req);
  const who = key ? await db.coachForKey(await hashKey(key)) : null;
  if (!who) return json(fail(null, -32001, "This APEX connector address isn't valid or was switched off. Make a new one in APEX › Business › ChatGPT and Claude."), 401);
  let body: unknown;
  try { body = await req.json(); } catch { return json(fail(null, -32700, "Parse error"), 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => answer(m as RpcMsg, db, who, now)))).filter((r) => r !== null);
    return out.length ? json(out) : new Response(null, { status: 202, headers: cors });
  }
  const res = await answer(body as RpcMsg, db, who, now);
  return res === null ? new Response(null, { status: 202, headers: cors }) : json(res);
}

/* ---------- Supabase ---------- */

const env = (k: string) => (typeof Deno !== "undefined" ? Deno.env.get(k) ?? "" : "");

function serviceDb(): Db {
  const base = `${env("SUPABASE_URL")}/rest/v1`;
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const get: Get = async <T,>(table: string, query: string) => {
    const res = await fetch(`${base}/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`${table}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return (await res.json()) as T[];
  };
  return {
    get,
    async insert<T>(table: string, row: Record<string, unknown>) {
      const res = await fetch(`${base}/${table}`, { method: "POST", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify(row) });
      if (!res.ok) throw new Error(`${table}: ${res.status} ${(await res.text()).slice(0, 200)}`);
      return ((await res.json()) as T[])[0]!;
    },
    async coachForKey(hash) {
      const rows = await get<{ id: string; coach_id: string; label: string }>("coach_api_keys", `key_hash=eq.${hash}&revoked_at=is.null&select=id,coach_id,label`);
      const row = rows[0];
      if (!row) return null;
      // Best effort: the coach sees "Used 2 minutes ago" in APEX.
      await fetch(`${base}/coach_api_keys?id=eq.${row.id}`, { method: "PATCH", headers, body: JSON.stringify({ last_used_at: new Date().toISOString() }) }).catch(() => {});
      return { coachId: row.coach_id, label: row.label };
    },
  };
}

if (typeof Deno !== "undefined") {
  Deno.serve((req: Request) => handle(req, serviceDb()).catch((e: unknown) => json(fail(null, -32603, e instanceof Error ? e.message : String(e)), 500)));
}
