import {
  addJob, isNetworkError, readOutbox, withSessionId, type OutboxJob,
  cleanQuestions, questionsProblem, readQuestions, type CheckInQuestion,
  INITIAL_WORKOUT, bestKgByExercise, emptyProgress, hasMeasurements, latestSetByExercise, newKey, nextDayKey, nextHistory, photoPath, programFromWorkout, stateForWorkout,
  toCheckIn, toCheckInRow, toItemRows, toLoggedSetRows, toMeasurement, toMeasurementRow, toMessages, toPhoto, toPreviousSession, toSessionLog, toWorkout, trendFromSets,
  withDayWorkout, withProgram,
  type ApexState, type ApexStore, type CheckInRow, type LoggedSetRow, type MeasurementInput, type MeasurementRow, type MessageRow, type PhotoRow, type PhotoUpload,
  MAX_RECENT, doneFromSessions, toRecentSession, VOICE_MAX_SECONDS, VOICE_MIN_SECONDS, voiceBody, voicePath, type PersonalBest, type PreviousSessionRow, type Program, type ProgramDay, type ProgressState, type ReadinessPoint, type SessionLog, type SessionRow, type SessionSets, type Workout, type WorkoutItemRow, type WorkoutRow,
} from "@apex/core";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { ensureExercises } from "./exerciseLibrary";

export const PHOTO_BUCKET = "progress-photos";
const VOICE_BUCKET = "voice-notes";
/** Signed photo links last an hour; every progress reload makes fresh ones. */
const PHOTO_URL_SECONDS = 3600;

export interface LiveStore extends ApexStore {
  status(): "loading" | "ready" | "no-program" | "error";
  error(): string | null;
  /** Check-ins, measurements or photos failed to load (e.g. the database update hasn't been run yet). The rest still works. */
  progressError(): string | null;
  /** Coach only: create the client's first program from the starter template. */
  createProgram(): Promise<void>;
  /** True once the program-builder migration (per-set targets, circuits) is in the database. */
  hasPlanColumns(): boolean;
  /** True once the exercise-notes SQL is in the database, so a note on an exercise is saved. */
  hasNoteColumn(): boolean;
  close(): void;
  /** Client: shown from the copy saved on this phone because there's no connection. */
  offline(): boolean;
  /** Client: sessions and messages done offline, still waiting to send. */
  pending(): OutboxJob[];
  /** Resolves once the last program change has been written (or failed: see error()). */
  flush(): Promise<void>;
  /** Loads the program again, e.g. after the client started an on-demand programme on the server. */
  reload(): Promise<void>;
  /** Coach only: save a session the coach ran in person. It lands in the client's history, marked as run by the coach. */
  saveCoachSession(log: SessionLog, sets: SessionSets): Promise<void>;
}

export const ONE_TO_ONE_SQL = "Saving sessions you run needs the latest database update (20261123090000_one_to_one.sql)";

interface Ids {
  coachId: string;
  clientId: string;
  /** Who is signed in. Decides which side of the thread a message comes from. */
  me: string;
}

const SAVE_DELAY_MS = 400;
/** Ignore realtime echoes this long after a local edit so they can't overwrite typing. */
const ECHO_GUARD_MS = 1500;

const empty = (): ApexState => stateForWorkout({ ...INITIAL_WORKOUT, items: [] }, { log: null, messages: [], history: { bestKg: {}, previous: null } });

interface DayRow extends WorkoutRow {
  day_index: number;
}

/** The new columns from the program-builder migration. Stripped when the database doesn't have them yet. */
const PLAN_COLUMNS = ["set_plan", "block_style"] as const;
const withoutPlan = (rows: WorkoutItemRow[]) => rows.map(({ set_plan: _p, block_style: _b, coach_note: _n, ...r }) => r);
/** Exercise notes came later than per-set targets, so they are dropped on their own first. */
const withoutNote = (rows: WorkoutItemRow[]) => rows.map(({ coach_note: _n, ...r }) => r);

/** Postgres "undefined column" (select) and PostgREST "column not in schema cache" (insert). */
const isMissingColumn = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "PGRST204";

const message = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);

/** ApexStore backed by Supabase. Loads the client's latest published program and keeps it live. */
export function createSupabaseStore(db: SupabaseClient, ids: Ids): LiveStore {
  let state = empty();
  let status: ReturnType<LiveStore["status"]> = "loading";
  let error: string | null = null;
  let workoutId: string | null = null;
  let programId: string | null = null;
  let versionId: string | null = null;
  /** Day the coach opened; the client always gets the next day to train. */
  let chosenDay: string | null = null;
  let savedKeys = new Set<string>();
  let savedDays = new Set<string>();
  let hasPlanColumns = true;
  let hasNoteColumn = true;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let lastLocalEdit = 0;
  let channel: RealtimeChannel | null = null;
  let loadSeq = 0;
  // False until the session_summary migration has run on this database; then we save without it.
  let hasSummaryColumn = true;
  let reloadTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  /** The last program write, so callers that change a program and leave can wait for it. */
  let writes: Promise<void> = Promise.resolve();
  let progressTimer: ReturnType<typeof setTimeout> | undefined;
  let progressError: string | null = null;
  let progressSeq = 0;
  let channelWorkoutId: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  /* ---------- Offline (client side only) ---------- */
  const isClient = ids.me === ids.clientId;
  const SNAP = `apex-offline-v1-${ids.clientId}`;
  const OUTBOX = `apex-outbox-v1-${ids.clientId}`;
  let offline = false;
  const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const store = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };
  const outbox = (): OutboxJob[] => { try { return readOutbox(localStorage.getItem(OUTBOX)); } catch { return []; } };
  const queue = (job: OutboxJob) => { store(OUTBOX, addJob(outbox(), job)); emit(); };
  /** The last good copy, so the app opens in the gym with no signal. Photos' links expire, so they're left out. */
  const saveSnapshot = () => {
    if (!isClient || status !== "ready") return;
    store(SNAP, { state: { ...state, progress: { ...state.progress, photos: [] } }, workoutId, programId, versionId, at: new Date().toISOString() });
  };
  const fromSnapshot = (): boolean => {
    if (!isClient) return false;
    try {
      const snap = JSON.parse(localStorage.getItem(SNAP) ?? "null") as { state: ApexState; workoutId: string | null; programId: string | null; versionId: string | null } | null;
      if (!snap?.state) return false;
      state = snap.state;
      workoutId = snap.workoutId;
      programId = snap.programId;
      versionId = snap.versionId;
      status = "ready";
      error = null;
      offline = true;
      emit();
      return true;
    } catch {
      return false;
    }
  };
  let flushing = false;
  /** Sends what waited, oldest first. Stops at the first failure and keeps the rest for next time. */
  async function sendOutbox() {
    if (!isClient || flushing || !online()) return;
    flushing = true;
    try {
      for (let list = outbox(); list.length; list = outbox()) {
        const job = list[0]!;
        if (job.kind === "message") {
          const { error: e } = await db.from("messages").insert({ coach_id: ids.coachId, client_id: ids.clientId, sender_id: ids.me, body: job.body, created_at: job.at });
          if (e) break;
        } else {
          let r = await db.from("sessions").insert(hasSummaryColumn ? { ...job.row, summary: job.summary } : job.row).select("id").single();
          if (r.error && isMissingColumn(r.error)) r = await db.from("sessions").insert(job.row).select("id").single();
          if (r.error || !r.data) break;
          if (job.sets.length) await db.from("logged_sets").insert(withSessionId(job.sets, (r.data as { id: string }).id));
        }
        store(OUTBOX, outbox().filter((j) => j.id !== job.id));
        emit();
      }
    } finally {
      flushing = false;
    }
  }
  if (isClient && typeof window !== "undefined") {
    window.addEventListener("online", () => { void sendOutbox().then(() => load()); });
    window.addEventListener("offline", () => emit());
  }
  const fail = (e: unknown) => {
    error = message(e);
    status = "error";
    emit();
  };

  async function load() {
    // Realtime can fire several reloads at once; only the newest one may write the state.
    const seq = ++loadSeq;
    const stale = () => seq !== loadSeq;
    try {
      const { data: program, error: pErr } = await db.from("programs").select("id, name, weeks").eq("client_id", ids.clientId).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (pErr) throw pErr;
      const [messages, progress] = await Promise.all([loadMessages(), loadProgress()]);
      if (stale()) return;
      if (!program) {
        status = "no-program";
        state = { ...empty(), messages, progress };
        emit();
        if (listeners.size) openChannel();
        return;
      }
      programId = program.id;
      const { data: version, error: vErr } = await db.from("program_versions").select("id").eq("program_id", program.id).order("version", { ascending: false }).limit(1).maybeSingle();
      if (vErr) throw vErr;
      if (!version) throw new Error("This program has no published version yet");
      versionId = version.id;
      const { data: dayRows, error: wErr } = await db.from("workouts").select("id, name, week, day_index, est_minutes").eq("program_version_id", version.id).order("week").order("day_index").returns<DayRow[]>();
      if (wErr) throw wErr;
      if (!dayRows?.length) throw new Error("This program has no workouts yet");
      const dayIds = dayRows.map((d) => d.id);

      const [{ data: items, error: iErr }, { data: recent, error: rErr }, { data: finished, error: fErr }, { data: previous, error: lErr }] = await Promise.all([
        db.from("workout_items").select("*").in("workout_id", dayIds).returns<WorkoutItemRow[]>(),
        db.from("logged_sets").select("session_id, exercise_id, load_kg, reps, seconds, rpe, sessions!inner(client_id)").eq("sessions.client_id", ids.clientId).order("completed_at", { ascending: false }).limit(300),
        db.from("sessions").select("workout_id, finished_at").eq("client_id", ids.clientId).in("workout_id", dayIds).not("finished_at", "is", null).order("finished_at", { ascending: false }).returns<{ workout_id: string; finished_at: string }[]>(),
        db.from("sessions").select("started_at, finished_at, sets_completed, volume_kg, workouts(name)").eq("client_id", ids.clientId).not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(1).maybeSingle<PreviousSessionRow>(),
      ]);
      if (iErr) throw iErr;
      if (rErr) throw rErr;
      if (fErr) throw fErr;
      if (lErr) throw lErr;
      // A trainer's own exercises (created or from YouTube) aren't in the built-in library: fetch the ones this plan uses.
      await ensureExercises(db, (items ?? []).map((i) => Number(i.exercise_id)));
      if (stale()) return;

      const recentSets = (recent ?? []) as unknown as Pick<LoggedSetRow, "session_id" | "exercise_id" | "load_kg" | "reps" | "seconds" | "rpe">[];
      // Sessions where the client chose the lighter version after the readiness check: left out of plateau alerts.
      // Readiness from recent sessions: the trend on the readiness screen, and lighter days to leave out of plateau alerts.
      const lighter = new Set<string>();
      const readiness: ReadinessPoint[] = [];
      if (hasSummaryColumn) {
        const { data: rows } = await db.from("sessions").select("id, started_at, readiness:summary->readiness").eq("client_id", ids.clientId).not("summary->readiness", "is", null).order("started_at", { ascending: false }).limit(100);
        for (const row of (rows ?? []) as { id: string; started_at: string; readiness: { score?: number; adjusted?: boolean } | null }[]) {
          if (row.readiness?.adjusted) lighter.add(row.id);
          if (typeof row.readiness?.score === "number" && readiness.length < 14) readiness.unshift({ at: row.started_at, score: row.readiness.score });
        }
        if (stale()) return;
      }
      // Finished sessions for the weekly story. Optional: a failure here never stops the workout loading.
      const { data: sessionRows } = await db.from("sessions")
        .select(`started_at, finished_at, session_rpe, sets_completed, volume_kg, workouts(name)${hasSummaryColumn ? ", bests:summary->bests" : ""}`)
        .eq("client_id", ids.clientId).not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(MAX_RECENT);
      const sessions = ((sessionRows ?? []) as unknown as (PreviousSessionRow & { bests?: PersonalBest[] | null })[]).map(toRecentSession);
      if (stale()) return;
      const last = latestSetByExercise(recentSets);
      const days: ProgramDay[] = dayRows.map((d) => ({ ...toWorkout(d, (items ?? []).filter((i) => i.workout_id === d.id), program.weeks, last), key: d.id, dayIndex: d.day_index }));
      const plan: Program = { name: program.name, weeks: program.weeks, days };
      const today = startOfToday();
      const doneToday = (finished ?? []).find((f) => f.finished_at >= today)?.workout_id ?? null;
      const coach = ids.me !== ids.clientId;
      const active = (coach && chosenDay && dayIds.includes(chosenDay) ? chosenDay : null) ?? nextDayKey(plan, new Set((finished ?? []).map((f) => f.workout_id)), doneToday);
      workoutId = active;

      const sessionCols = `id, started_at, finished_at, session_rpe, sets_completed, volume_kg, prs, note${hasSummaryColumn ? ", summary" : ""}`;
      const { data: session, error: sErr } = await db.from("sessions").select(sessionCols).eq("client_id", ids.clientId).eq("workout_id", active ?? "").not("finished_at", "is", null).gte("finished_at", today).order("finished_at", { ascending: false }).limit(1).maybeSingle<SessionRow>();
      if (sErr && isMissingColumn(sErr) && hasSummaryColumn) {
        hasSummaryColumn = false;
        return void (await load());
      }
      if (sErr) throw sErr;
      hasPlanColumns = !(items ?? []).length || PLAN_COLUMNS.every((c) => c in (items?.[0] ?? {}));
      hasNoteColumn = !(items ?? []).length || "coach_note" in (items?.[0] ?? {});
      if (stale()) return;
      const next = withProgram({ ...state, messages, progress, history: { bestKg: bestKgByExercise(recentSets), previous: previous ? toPreviousSession(previous) : null, trend: trendFromSets(recentSets, lighter), readiness, sessions } }, plan, active ?? undefined);
      savedKeys = new Set(next.workout.items.map((i) => i.key));
      savedDays = new Set(dayIds);
      state = { ...next, log: session ? toSessionLog(session, next.workout.name) : null, done: doneFromSessions(finished ?? []) };
      status = "ready";
      error = null;
      offline = false;
      saveSnapshot();
      emit();
      void sendOutbox();
      if (listeners.size) openChannel();
    } catch (e) {
      if (isNetworkError(e, online()) && fromSnapshot()) return;
      fail(e);
    }
  }

  // Voice note columns arrive with the chat-tools SQL; until then messages load without them.
  let hasVoiceColumns = true;
  async function loadMessages() {
    const thread = (cols: string) => db.from("messages").select(cols).eq("coach_id", ids.coachId).eq("client_id", ids.clientId).order("created_at").returns<MessageRow[]>();
    let { data, error: mErr } = await thread(hasVoiceColumns ? "sender_id, body, created_at, voice_path, voice_seconds" : "sender_id, body, created_at");
    if (mErr && hasVoiceColumns && isMissingColumn(mErr)) {
      hasVoiceColumns = false;
      ({ data, error: mErr } = await thread("sender_id, body, created_at"));
    }
    if (mErr) throw mErr;
    return toMessages(data ?? [], ids.coachId);
  }

  /** Never throws: progress is extra, so a failure here must not take the program and messages down with it. */
  async function loadProgress(): Promise<ProgressState> {
    try {
      const [ci, ms, ph, rel] = await Promise.all([
        db.from("check_ins").select("*").eq("client_id", ids.clientId).order("submitted_at", { ascending: false }).limit(104).returns<CheckInRow[]>(),
        db.from("body_measurements").select("*").eq("client_id", ids.clientId).order("measured_at").limit(500).returns<MeasurementRow[]>(),
        db.from("progress_photos").select("*").eq("client_id", ids.clientId).order("taken_at").limit(300).returns<PhotoRow[]>(),
        db.from("coach_clients").select("check_in_day").eq("coach_id", ids.coachId).eq("client_id", ids.clientId).maybeSingle<{ check_in_day: number }>(),
      ]);
      for (const r of [ci, ms, ph, rel]) if (r.error) throw r.error;
      const photos = ph.data ?? [];
      const urls = new Map<string, string>();
      if (photos.length) {
        const { data, error: uErr } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(photos.map((r) => r.storage_path), PHOTO_URL_SECONDS);
        if (uErr) throw uErr;
        for (const u of data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
      }
      progressError = null;
      return {
        checkIns: (ci.data ?? []).map(toCheckIn),
        measurements: (ms.data ?? []).map(toMeasurement),
        photos: photos.map((r) => toPhoto(r, urls.get(r.storage_path) ?? null)),
        checkInDay: rel.data?.check_in_day ?? 0,
        questions: await loadQuestions(),
      };
    } catch (e) {
      progressError = message(e);
      return state.progress ?? emptyProgress();
    }
  }

  /** The coach's own check-in questions. None until the questions SQL is run. */
  async function loadQuestions(): Promise<CheckInQuestion[]> {
    const { data, error: e } = await db.from("coach_check_in_forms").select("questions").eq("coach_id", ids.coachId).maybeSingle<{ questions: unknown }>();
    return e ? [] : readQuestions(data?.questions);
  }

  async function reloadProgress() {
    const seq = ++progressSeq;
    const progress = await loadProgress();
    if (seq !== progressSeq) return;
    state = { ...state, progress };
    emit();
  }

  async function uploadPhotos(photos: PhotoUpload[], checkInId: string | null) {
    for (const p of photos) {
      const id = crypto.randomUUID();
      const path = photoPath(ids.clientId, p.pose, id);
      const { error: upErr } = await db.storage.from(PHOTO_BUCKET).upload(path, p.file, { contentType: p.file.type || "image/jpeg", upsert: false });
      if (upErr) throw upErr;
      const { error: rowErr } = await db.from("progress_photos").insert({ id, client_id: ids.clientId, check_in_id: checkInId, pose: p.pose, storage_path: path });
      if (rowErr) {
        await db.storage.from(PHOTO_BUCKET).remove([path]);
        throw rowErr;
      }
    }
  }

  async function insertMeasurements(m: MeasurementInput, checkInId: string | null) {
    if (!hasMeasurements(m)) return;
    const { error: mErr } = await db.from("body_measurements").insert(toMeasurementRow(m, ids.clientId, crypto.randomUUID(), checkInId));
    if (mErr) throw mErr;
  }

  // The realtime channel lives while someone is listening. Tying it to listeners (rather than to
  // React effects) keeps it alive through StrictMode's mount/unmount/mount in development.
  function openChannel() {
    clearTimeout(closeTimer);
    // Wait for the first load, then (re)open once we know which workout to follow.
    if (status === "loading") return;
    if (channel && channelWorkoutId === `${workoutId}|${versionId}`) return;
    closeChannel();
    channelWorkoutId = `${workoutId}|${versionId}`;
    const reload = () => {
      if (Date.now() - lastLocalEdit < ECHO_GUARD_MS) return;
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => void load(), 250);
    };
    const progressChanged = () => {
      clearTimeout(progressTimer);
      progressTimer = setTimeout(() => void reloadProgress(), 250);
    };
    let ch = db.channel(`apex-${ids.clientId}-${Math.random().toString(36).slice(2)}`);
    if (workoutId) ch = ch.on("postgres_changes", { event: "*", schema: "public", table: "workout_items", filter: `workout_id=eq.${workoutId}` }, reload);
    if (versionId) ch = ch.on("postgres_changes", { event: "*", schema: "public", table: "workouts", filter: `program_version_id=eq.${versionId}` }, reload);
    for (const table of ["check_ins", "body_measurements", "progress_photos"]) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table, filter: `client_id=eq.${ids.clientId}` }, progressChanged);
    }
    channel = ch
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions", filter: `client_id=eq.${ids.clientId}` }, reload)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `client_id=eq.${ids.clientId}` }, async () => {
        try { state = { ...state, messages: await loadMessages() }; emit(); } catch (e) { fail(e); }
      })
      // Catch anything that changed between the first load and the channel going live.
      .subscribe((s) => { if (s === "SUBSCRIBED") void load(); });
  }

  function closeChannel() {
    if (channel) void db.removeChannel(channel);
    channel = null;
  }

  /** Writes item rows, dropping the per-set and circuit columns if the migration hasn't run yet. */
  async function upsertItems(rows: WorkoutItemRow[]) {
    const send = !hasPlanColumns ? withoutPlan(rows) : hasNoteColumn ? rows : withoutNote(rows);
    const { error: e } = await db.from("workout_items").upsert(send);
    if (e && isMissingColumn(e) && hasNoteColumn) {
      hasNoteColumn = false;
      emit();
      return upsertItems(rows);
    }
    if (e && isMissingColumn(e) && hasPlanColumns) {
      hasPlanColumns = false;
      emit();
      return upsertItems(rows);
    }
    if (e) throw e;
  }

  /** Saves one day's items. Takes the day's id and saved keys up front, so a day switch mid-save can't mix them up. */
  async function persistWorkout(w: Workout, id = workoutId, saved = savedKeys) {
    if (!id) return;
    const rows = toItemRows(w, id);
    const removed = [...saved].filter((k) => !w.items.some((i) => i.key === k));
    // Positions are unique per workout, so park the old rows out of the way before rewriting the order.
    if (rows.length) await upsertItems(rows.map((r) => ({ ...r, position: r.position + 1000 })));
    if (removed.length) {
      const { error: e2 } = await db.from("workout_items").delete().in("id", removed);
      if (e2) throw e2;
    }
    if (rows.length) await upsertItems(rows);
    const { error: e4 } = await db.from("workouts").update({ est_minutes: w.minutes, name: w.name }).eq("id", id);
    if (e4) throw e4;
    if (id === workoutId) savedKeys = new Set(w.items.map((i) => i.key));
  }


  /** Adds, removes and re-dates days, and saves items changed by a whole-program edit. Typing in the open day goes through persistWorkout. */
  async function persistProgram(before: Program, after: Program) {
    if (!versionId || !programId) return;
    const removed = before.days.filter((d) => !after.days.some((a) => a.key === d.key)).map((d) => d.key).filter((k) => savedDays.has(k));
    const added = after.days.filter((d) => !savedDays.has(d.key));
    const moved = after.days.filter((d) => {
      const b = before.days.find((x) => x.key === d.key);
      return b && savedDays.has(d.key) && (b.week !== d.week || b.dayIndex !== d.dayIndex || b.name !== d.name || b.minutes !== d.minutes);
    });
    if (removed.length) {
      const { error: e } = await db.from("workouts").delete().in("id", removed);
      if (e) throw e;
    }
    if (added.length) {
      const { error: e } = await db.from("workouts").insert(added.map((d) => dayRow(d, versionId as string)));
      if (e) throw e;
      const rows = added.flatMap((d) => toItemRows(d, d.key));
      if (rows.length) await upsertItems(rows);
    }
    for (const d of moved) {
      const { error: e } = await db.from("workouts").update({ name: d.name, week: d.week, day_index: d.dayIndex, est_minutes: d.minutes }).eq("id", d.key);
      if (e) throw e;
    }
    // Items changed inside days that already exist (Copilot, plateau fixes, APEX Twin): park, prune, then write.
    const changed = after.days.filter((d) => {
      const b = before.days.find((x) => x.key === d.key);
      return b && savedDays.has(d.key) && !moved.includes(d) && JSON.stringify(b.items) !== JSON.stringify(d.items);
    }).concat(moved.filter((d) => JSON.stringify(before.days.find((x) => x.key === d.key)?.items) !== JSON.stringify(d.items)));
    if (changed.length) {
      const rows = changed.flatMap((d) => toItemRows(d, d.key));
      if (rows.length) await upsertItems(rows.map((r) => ({ ...r, position: r.position + 1000 })));
      const kept = new Set(after.days.flatMap((d) => d.items.map((i) => i.key)));
      const gone = changed.flatMap((d) => before.days.find((x) => x.key === d.key)?.items.map((i) => i.key) ?? []).filter((k) => !kept.has(k));
      if (gone.length) {
        const { error: e } = await db.from("workout_items").delete().in("id", gone);
        if (e) throw e;
      }
      if (rows.length) await upsertItems(rows);
      if (changed.some((d) => d.key === workoutId)) savedKeys = new Set((after.days.find((d) => d.key === workoutId)?.items ?? []).map((i) => i.key));
    }
    if (before.weeks !== after.weeks || before.name !== after.name) {
      const { error: e } = await db.from("programs").update({ weeks: after.weeks, name: after.name }).eq("id", programId);
      if (e) throw e;
    }
    savedDays = new Set(after.days.map((d) => d.key));
  }

  void load();

  return {
    get: () => state,
    status: () => status,
    offline: () => offline || (isClient && !online()),
    pending: () => (isClient ? outbox() : []),
    error: () => error,
    progressError: () => progressError,
    hasPlanColumns: () => hasPlanColumns,
    hasNoteColumn: () => hasNoteColumn,
    subscribe(listener) {
      listeners.add(listener);
      openChannel();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          clearTimeout(closeTimer);
          closeTimer = setTimeout(closeChannel, 1000);
        }
      };
    },
    saveWorkout(workout) {
      state = { ...state, workout, program: withDayWorkout(state.program, state.activeDay, workout) };
      lastLocalEdit = Date.now();
      emit();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { lastLocalEdit = Date.now(); persistWorkout(state.workout).catch(fail); }, SAVE_DELAY_MS);
    },
    selectDay(key) {
      if (key === state.activeDay) return;
      clearTimeout(saveTimer);
      // Save what was typed on the day being left before switching.
      const leaving = state.workout;
      const pending = workoutId ? persistWorkout(leaving) : Promise.resolve();
      chosenDay = key;
      state = withProgram({ ...state, log: null }, state.program, key);
      workoutId = state.activeDay;
      savedKeys = new Set(state.workout.items.map((i) => i.key));
      emit();
      closeChannel();
      void pending.then(() => load()).catch(fail);
    },
    saveProgram(program, activeDay) {
      const before = state.program;
      const switching = activeDay !== undefined && activeDay !== state.activeDay;
      if (switching) chosenDay = activeDay;
      state = withProgram(state, program, activeDay);
      workoutId = state.activeDay;
      if (switching) savedKeys = new Set(before.days.find((d) => d.key === state.activeDay)?.items.map((i) => i.key) ?? []);
      lastLocalEdit = Date.now();
      emit();
      writes = persistProgram(before, state.program).then(() => { if (switching) { closeChannel(); return load(); } }).catch(fail);
    },
    startProgram(program) {
      status = "loading";
      emit();
      chosenDay = null;
      void insertProgram(db, { ...ids, hasPlanColumns }, program).then(() => load()).catch(fail);
    },
    finishSession(log, sets, extra) {
      // A shelf session is saved against no planned day, so today's planned workout stays open.
      const done = extra ?? state.workout;
      state = extra ? { ...state, history: nextHistory(state.history, log, extra, sets) } : { ...state, log, history: nextHistory(state.history, log, state.workout, sets), done: { ...state.done, [state.activeDay]: new Date().toISOString() } };
      emit();
      saveSnapshot();
      const setRows = (sessionId: string) => toLoggedSetRows(sets, done, sessionId).map((r) => (extra ? { ...r, workout_item_id: null } : r));
      const startedAt = new Date(Date.now() - log.minutes * 60000).toISOString();
      const row: Record<string, unknown> = {
        client_id: ids.clientId, workout_id: extra ? null : workoutId, started_at: startedAt, finished_at: new Date().toISOString(),
        session_rpe: log.rpe, sets_completed: log.sets, volume_kg: log.volumeKg, prs: log.prs, note: log.note ?? null,
      };
      // No signal: keep it on the phone and send it when the connection is back.
      const later = () => queue({ kind: "session", id: crypto.randomUUID(), at: new Date().toISOString(), row, summary: log.summary ?? null, sets: setRows("").map(({ session_id: _s, ...r }) => r) });
      if (isClient && !online()) return later();
      void (async () => {
        const insert = (withSummary: boolean) =>
          db.from("sessions").insert(withSummary ? { ...row, summary: log.summary ?? null } : row).select("id").single();
        let { data, error: e1 } = await insert(hasSummaryColumn);
        if (e1 && isMissingColumn(e1) && hasSummaryColumn) {
          hasSummaryColumn = false;
          ({ data, error: e1 } = await insert(false));
        }
        if (e1 && isClient && isNetworkError(e1, online())) return later();
        if (e1 || !data) throw e1 ?? new Error("The session wasn't saved");
        const rows = setRows(data.id);
        if (rows.length) {
          const { error: e2 } = await db.from("logged_sets").insert(rows);
          if (e2) throw e2;
        }
      })().catch(fail);
    },
    async saveCoachSession(log, sets) {
      if (isClient) throw new Error("Only the coach can run a session for a client");
      const startedAt = new Date(Date.now() - log.minutes * 60000).toISOString();
      const row: Record<string, unknown> = {
        client_id: ids.clientId, workout_id: workoutId, started_at: startedAt, finished_at: new Date().toISOString(),
        session_rpe: log.rpe, sets_completed: log.sets, volume_kg: log.volumeKg, prs: log.prs, note: log.note ?? null,
        source: "coach", coached_by: ids.me,
      };
      const insert = (withSummary: boolean) =>
        db.from("sessions").insert(withSummary ? { ...row, summary: log.summary ?? null } : row).select("id").single();
      let { data, error: e1 } = await insert(hasSummaryColumn);
      if (e1 && isMissingColumn(e1) && hasSummaryColumn) {
        hasSummaryColumn = false;
        ({ data, error: e1 } = await insert(false));
      }
      // Missing column, the old source check, or no insert policy yet: all mean the SQL hasn't been run.
      if (e1 && (isMissingColumn(e1) || e1.code === "23514" || e1.code === "42501")) throw new Error(ONE_TO_ONE_SQL);
      if (e1 || !data) throw new Error(`The session wasn't saved (${message(e1)})`);
      const rows = toLoggedSetRows(sets, state.workout, data.id);
      if (rows.length) {
        const { error: e2 } = await db.from("logged_sets").insert(rows);
        if (e2) throw new Error(`The session was saved, but its sets weren't (${e2.message})`);
      }
      state = { ...state, history: nextHistory(state.history, log, state.workout, sets), done: { ...state.done, [state.activeDay]: new Date().toISOString() } };
      emit();
    },
    sendMessage(from, text) {
      state = { ...state, messages: [...state.messages, { from, text, time: "Now" }] };
      emit();
      const later = () => queue({ kind: "message", id: crypto.randomUUID(), at: new Date().toISOString(), body: text });
      if (isClient && !online()) return later();
      void db.from("messages").insert({ coach_id: ids.coachId, client_id: ids.clientId, sender_id: ids.me, body: text }).then(({ error: e }) => {
        if (e && isClient && isNetworkError(e, online())) later();
        else if (e) fail(e);
      });
    },
    async sendVoice(from, audio, seconds) {
      if (!online()) throw new Error("Voice notes need a connection. Try again when you're back online.");
      const secs = Math.max(VOICE_MIN_SECONDS, Math.min(VOICE_MAX_SECONDS, Math.round(seconds)));
      const type = audio.type || "audio/webm";
      const path = voicePath(ids.clientId, crypto.randomUUID(), type);
      const up = await db.storage.from(VOICE_BUCKET).upload(path, audio, { contentType: type.split(";")[0], upsert: false });
      if (up.error) throw new Error(/bucket not found/i.test(up.error.message) ? "Voice notes need the latest database update (20261120090000_business_chat_tools.sql)" : `Couldn't send the voice note (${up.error.message})`);
      const { error: e } = await db.from("messages").insert({ coach_id: ids.coachId, client_id: ids.clientId, sender_id: ids.me, body: voiceBody(secs), voice_path: path, voice_seconds: secs });
      if (e) {
        void db.storage.from(VOICE_BUCKET).remove([path]);
        throw new Error(isMissingColumn(e) ? "Voice notes need the latest database update (20261120090000_business_chat_tools.sql)" : `Couldn't send the voice note (${e.message})`);
      }
      state = { ...state, messages: [...state.messages, { from, text: voiceBody(secs), time: "Now", voice: { path, seconds: secs } }] };
      emit();
    },
    async voiceUrl(path) {
      const { data, error: e } = await db.storage.from(VOICE_BUCKET).createSignedUrl(path, 3600);
      if (e || !data) throw e ?? new Error("Couldn't open the voice note");
      return data.signedUrl;
    },
    async submitCheckIn(checkIn, measurements, photos) {
      const id = crypto.randomUUID();
      const { error: e1 } = await db.from("check_ins").insert(toCheckInRow(checkIn, ids.clientId, id));
      if (e1) throw e1;
      try {
        await insertMeasurements(measurements, id);
        await uploadPhotos(photos, id);
      } catch (e) {
        // The check-in itself is in, so sending again would duplicate it. Say what's missing instead.
        throw Object.assign(new Error(`Your check-in was sent, but some measurements or photos didn't save (${message(e)}). You can add them from Progress.`), { sent: true });
      } finally {
        await reloadProgress();
      }
    },
    async logMeasurements(measurements) {
      await insertMeasurements(measurements, null);
      await reloadProgress();
    },
    async addPhotos(photos) {
      try {
        await uploadPhotos(photos, null);
      } finally {
        await reloadProgress();
      }
    },
    async deletePhoto(id) {
      const photo = state.progress.photos.find((p) => p.id === id);
      const { error: e1 } = await db.from("progress_photos").delete().eq("id", id);
      if (e1) throw e1;
      if (photo) await db.storage.from(PHOTO_BUCKET).remove([photo.path]);
      await reloadProgress();
    },
    async reviewCheckIn(id, reply) {
      const { data, error: e1 } = await db.from("check_ins").update({ coach_reply: reply.trim() || null, reviewed_at: new Date().toISOString() }).eq("id", id).select("id");
      if (e1) throw e1;
      if (!data?.length) throw new Error("Couldn't save the reply. Check the database update has been run.");
      await reloadProgress();
    },
    async saveCheckInQuestions(questions) {
      const problem = questionsProblem(questions);
      if (problem) throw new Error(problem);
      const { error: e1 } = await db.from("coach_check_in_forms").upsert({ coach_id: ids.coachId, questions: cleanQuestions(questions), updated_at: new Date().toISOString() });
      if (e1) throw new Error(e1.code === "42P01" || e1.code === "PGRST205" ? "Your own questions need the check-in questions SQL in Supabase first." : e1.message);
      await reloadProgress();
    },
    async setCheckInDay(day) {
      const { data, error: e1 } = await db.from("coach_clients").update({ check_in_day: day }).eq("coach_id", ids.coachId).eq("client_id", ids.clientId).select("check_in_day");
      if (e1) throw e1;
      if (!data?.length) throw new Error("Couldn't change the check-in day");
      await reloadProgress();
    },
    async createProgram() {
      try {
        const day = { ...INITIAL_WORKOUT, items: INITIAL_WORKOUT.items.map((i) => ({ ...i, key: newKey() })) };
        await insertProgram(db, { ...ids, hasPlanColumns }, programFromWorkout(day, newKey(), "Foundations"));
        await load();
      } catch (e) {
        fail(e);
      }
    },
    reset() {
      /* live data is never reset from the app */
    },
    flush() {
      return writes;
    },
    reload() {
      chosenDay = null;
      return load();
    },
    close() {
      clearTimeout(saveTimer);
      clearTimeout(reloadTimer);
      clearTimeout(progressTimer);
      closeChannel();
    },
  };
}

function startOfToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

const dayRow = (d: ProgramDay, version: string) => ({ id: d.key, program_version_id: version, name: d.name, week: d.week, day_index: d.dayIndex, est_minutes: d.minutes });

/** Gives a client a new program (a template, an import, the starter): the latest program is the one that counts,
    older ones stay as history. Used for the open client and when assigning a template to several clients. */
export async function insertProgram(db: SupabaseClient, ids: { coachId: string; clientId: string; me: string; hasPlanColumns?: boolean }, plan: Program): Promise<void> {
  const { data: program, error: e1 } = await db.from("programs").insert({ coach_id: ids.coachId, client_id: ids.clientId, name: plan.name, weeks: Math.min(52, Math.max(1, plan.weeks)) }).select("id").single();
  if (e1) throw e1;
  const { data: version, error: e2 } = await db.from("program_versions").insert({ program_id: program.id, version: 1, published_at: new Date().toISOString(), published_by: ids.me }).select("id").single();
  if (e2) throw e2;
  const { error: e3 } = await db.from("workouts").insert(plan.days.map((d) => dayRow(d, version.id)));
  if (e3) throw e3;
  const rows = plan.days.flatMap((d) => toItemRows(d, d.key));
  if (!rows.length) return;
  // Try with everything, then without notes (newest column), then without per-set targets too.
  const tries = ids.hasPlanColumns === false ? [withoutPlan(rows)] : [rows, withoutNote(rows), withoutPlan(rows)];
  for (const [i, send] of tries.entries()) {
    const { error } = await db.from("workout_items").insert(send);
    if (!error) return;
    if (!isMissingColumn(error) || i === tries.length - 1) throw error;
  }
}

/** Each client's current (newest) programme: name, length and start, for grouping and for spotting ones about to end. */
export async function latestPrograms(db: SupabaseClient, clientIds: string[]): Promise<Record<string, { name: string; weeks: number; createdAt: string }>> {
  if (!clientIds.length) return {};
  const { data, error } = await db.from("programs").select("client_id, name, weeks, created_at").in("client_id", clientIds).order("created_at", { ascending: false }).limit(2000);
  if (error) throw error;
  const out: Record<string, { name: string; weeks: number; createdAt: string }> = {};
  for (const r of (data ?? []) as { client_id: string; name: string; weeks: number; created_at: string }[]) if (!(r.client_id in out)) out[r.client_id] = { name: r.name, weeks: r.weeks, createdAt: r.created_at };
  return out;
}

/** Each client's current programme name. */
export async function latestProgramNames(db: SupabaseClient, clientIds: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(Object.entries(await latestPrograms(db, clientIds)).map(([id, p]) => [id, p.name]));
}

/** A client's current programme as written (no history), to compare with another before sharing changes. */
export async function loadLatestProgram(db: SupabaseClient, clientId: string): Promise<Program | null> {
  const { data: program, error: pErr } = await db.from("programs").select("id, name, weeks").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (pErr) throw pErr;
  if (!program) return null;
  const { data: version, error: vErr } = await db.from("program_versions").select("id").eq("program_id", program.id).order("version", { ascending: false }).limit(1).maybeSingle();
  if (vErr) throw vErr;
  if (!version) return { name: program.name, weeks: program.weeks, days: [] };
  const { data: dayRows, error: wErr } = await db.from("workouts").select("id, name, week, day_index, est_minutes").eq("program_version_id", version.id).order("week").order("day_index").returns<DayRow[]>();
  if (wErr) throw wErr;
  const ids = (dayRows ?? []).map((d) => d.id);
  const { data: items, error: iErr } = ids.length ? await db.from("workout_items").select("*").in("workout_id", ids).returns<WorkoutItemRow[]>() : { data: [], error: null };
  if (iErr) throw iErr;
  await ensureExercises(db, (items ?? []).map((i) => Number(i.exercise_id)));
  return { name: program.name, weeks: program.weeks, days: (dayRows ?? []).map((d) => ({ ...toWorkout(d, (items ?? []).filter((i) => i.workout_id === d.id), program.weeks), key: d.id, dayIndex: d.day_index })) };
}
