import {
  addExercise, allExercises, alternativesFor, estimatedOneRepMax, exerciseById, exerciseFor, insertExercise, isSuperset, kgFromPercent, moveItem, parseLastTime, removeItem, searchExercises,
  swapExercise, toggleSuperset, toggleWarmup, isWarmup, updateItem, DAY_NAMES, addDay, blockAt, blockLabel, freeDayIndex, setCircuit, setRounds, setTargets, setVarySets, updateSetTarget,
  type Exercise, type Program, type Workout, type WorkoutItem,
  planChanges, toTemplate,
} from "@apex/core";
import { useApexState } from "@apex/core/react";
import { Icons, Sheet, useUnits } from "@apex/ui";
import { Fragment, useEffect, useMemo, useRef, useState, type DragEvent, lazy } from "react";
import { useAppInfo, useStoreStatus } from "../../app/AppContext";
import { useStore } from "../../data/StoreContext";
import { AiAdjust } from "./AiAdjust";
import { PlanUpdateSheet } from "./PlanUpdate";
import { Copilot } from "./Copilot";
import { CopyToClients } from "./CopyToClients";
import { ImportPdf } from "./ImportPdf";
import { AiDraftsCard, aiChange, useAiConnectApi } from "./AiDrafts";
import { AskAi } from "./AskAi";
import { clientAsks } from "@apex/core";
import type { AiDraft } from "@apex/core";
import { ProgramBar } from "./ProgramBar";
import { ShelfSheet } from "../../app/CoachingParts";
import { useCoaching } from "../../data/coaching";
import { PlateauFixes, usePlateaus } from "./Plateaus";
import { Templates } from "./Templates";
import { demoTemplates, liveTemplates } from "../../data/templates";
import type { CoachLiveProps } from "../CoachApp";
import { EXERCISE_MIME, LibraryPanel } from "./LibraryPanel";
import { ExerciseLibrary, type LibraryTab } from "./ExerciseLibrary";
import { useExerciseLibrary, useExercisesVersion } from "../exerciseLibraryContext";

/* Loaded when first opened, so the app starts faster. */
const PlanBuilder = lazy(() => import("./PlanBuilder").then((m) => ({ default: m.PlanBuilder })));

const RECENT_IDS = [2, 9, 13];
/** Drag payload for a workout row being moved. */
const ITEM_MIME = "application/x-apex-item";

const hasType = (e: DragEvent, type: string) => Array.from(e.dataTransfer.types).includes(type);
const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

const highlight = (name: string, q: string) => {
  const s = q.trim();
  const i = name.toLowerCase().indexOf(s.toLowerCase());
  if (!s || i < 0) return name;
  return <>{name.slice(0, i)}<mark>{name.slice(i, i + s.length)}</mark>{name.slice(i + s.length)}</>;
};

export type BuilderStart = "templates" | "plan" | "copilot" | "paste" | "share" | "block";

export function Builder({ say, onInvite, live, start }: { say: (m: string) => void; onInvite: () => void; live?: CoachLiveProps; /** Open straight onto a tool (from quick find). */ start?: BuilderStart }) {
  const u = useUnits();
  const store = useStore();
  const { clientName, mode } = useAppInfo();
  const { status, error } = useStoreStatus();
  const { workout, program, activeDay } = useApexState(store);
  const [templatesOpen, setTemplatesOpen] = useState(start === "templates");
  const [q, setQ] = useState("");
  const [swapping, setSwapping] = useState<WorkoutItem | null>(null);
  const [plateauOpen, setPlateauOpen] = useState<number | null>(null);
  const [notesOpen, setNotesOpen] = useState<Record<string, boolean>>({});
  const plateaus = usePlateaus();
  const [aiOpen, setAiOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(start === "copilot");
  const [planOpen, setPlanOpen] = useState(start === "plan");
  const coaching = useCoaching();
  const [shelfOpen, setShelfOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(start === "share" && !!live && (live.clients?.length ?? 0) > 1);
  const [libOpen, setLibOpen] = useState(false);
  /* What the importer reads: a PDF, or "text" to paste one in. */
  const [importing, setImporting] = useState<File | "text" | null>(start === "paste" ? "text" : null);
  // A programme draft from ChatGPT or Claude being checked in the import sheet.
  const [aiDraft, setAiDraft] = useState<AiDraft | null>(null);
  const [draftsNonce, setDraftsNonce] = useState(0);
  const aiApi = useAiConnectApi(live);
  const openDraft = (d: AiDraft) => { setAiDraft(d); setImporting("text"); };
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const libVersion = useExercisesVersion();
  const library = useExerciseLibrary();
  const hits = useMemo(() => searchExercises(q, 6, allExercises()), [q, libVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  /* The full exercise library page, opened on a tab (and with a name when creating from a search). */
  const [libPage, setLibPage] = useState<{ tab: LibraryTab; name?: string } | null>(null);
  /* What each day looked like when the coach opened it (or last told the client), to say what changed on publish. */
  const baselines = useRef<Record<string, Workout>>({});
  const [publishing, setPublishing] = useState(false);
  /* A whole programme just brought in from a PDF or text: offer to send it and to keep it as a template. */
  const [imported, setImported] = useState<{ name: string; sessions: number; weeks: number; perWeek: number; sent: boolean; saved: boolean } | null>(null);
  useEffect(() => {
    if (status === "ready" && activeDay && !baselines.current[activeDay]) baselines.current[activeDay] = structuredClone(workout);
  }, [status, activeDay, workout]);
  const changes = useMemo(() => { const b = baselines.current[activeDay]; return b ? planChanges(b, workout) : []; }, [activeDay, workout]);
  const published = () => { baselines.current[activeDay] = structuredClone(store.get().workout); setPublishing(false); };

  const edit = (fn: (w: Workout) => Workout) => store.saveWorkout(fn(store.get().workout));
  const upd = (key: string, patch: Partial<WorkoutItem>) => edit((w) => updateItem(w, key, patch));
  const add = (ex: Exercise, at?: number) => {
    const cur = store.get().workout;
    const next = at === undefined ? addExercise(cur, ex) : insertExercise(cur, ex, at);
    const item = next.items.find((i) => !cur.items.some((c) => c.key === i.key));
    edit(() => next);
    setQ("");
    setFresh(item?.key ?? null);
    say(`${ex.name} added${item ? ` as ${item.group}` : ""} · rest ${item?.restSeconds} s`);
  };
  const move = (key: string, at: number) => edit((w) => moveItem(w, key, at));
  /* "75%" in the kg box loads 75% of the estimated 1RM from the last logged set. */
  const setKg = (it: WorkoutItem, raw: string) => {
    const pct = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(raw.trim());
    // Typed in the coach's unit (kg or lb), stored in kg.
    if (!pct) return upd(it.key, { kg: u.toKg(Number(raw.replace(",", ".")) || 0) });
    const kg = kgFromPercent(it, Number(pct[1]?.replace(",", ".")));
    if (kg === null) return say("No logged sets yet, so there's no 1RM to work from");
    upd(it.key, { kg });
    say(`${pct[1]}% of the estimated 1RM = ${u.fw(kg)}`);
  };

  /* Where a drop at this pointer height lands: before the first row whose middle is below it. */
  const indexAt = (y: number) => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [];
    const i = Array.from(rows).findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
    return i < 0 ? rows.length : i;
  };
  const onListOver = (e: DragEvent) => {
    if (hasType(e, EXERCISE_MIME) || hasType(e, ITEM_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = hasType(e, ITEM_MIME) ? "move" : "copy";
      setDropAt(indexAt(e.clientY));
    }
  };
  const onListDrop = (e: DragEvent) => {
    const exId = e.dataTransfer.getData(EXERCISE_MIME);
    const key = e.dataTransfer.getData(ITEM_MIME);
    if (!exId && !key) return;
    e.preventDefault();
    e.stopPropagation();
    const at = indexAt(e.clientY);
    if (exId) add(exerciseById(Number(exId)), at);
    else move(key, at);
    setDropAt(null);
    setArmed(null);
  };
  /* A PDF dropped anywhere on the builder opens the importer. */
  const onPageOver = (e: DragEvent) => { if (hasType(e, "Files")) { e.preventDefault(); setFileOver(true); } };
  const onPageDrop = (e: DragEvent) => {
    if (!hasType(e, "Files")) return;
    e.preventDefault();
    setFileOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => isPdf(f) || f.type.startsWith("image/"));
    if (file) setImporting(file);
    else say("Drop a PDF or a photo of a programme to import it");
  };

  const first = clientName.split(" ")[0] ?? clientName;
  const openDay = program.days.find((d) => d.key === activeDay);
  const duplicateDay = () => {
    if (!openDay) return;
    const at = freeDayIndex(program, openDay.week, openDay.dayIndex);
    if (at === null) return say(`Week ${openDay.week} has no free day left`);
    const { program: p, day } = addDay(program, openDay.week, at, workout);
    store.saveProgram(p, day.key);
    say(`${workout.name} duplicated to ${DAY_NAMES[at]}`);
  };
  const bringInProgram = (p: Program, msg: string) => {
    const hasPlan = status === "ready" && program.days.some((d) => d.items.length > 0);
    if (hasPlan && !confirm(`Replace ${first}'s current programme with “${p.name}”? Their past sessions and records are kept.`)) return;
    store.startProgram(p);
    setImporting(null);
    if (aiDraft) {
      if (aiDraft.id === "sample-ai-change") { try { localStorage.setItem("apex-ai-demo-change-done", "1"); } catch { /* this visit only */ } setDraftsNonce((n) => n + 1); }
      else void aiApi.markUsed(aiDraft.id).then(() => setDraftsNonce((n) => n + 1));
      setAiDraft(null);
    }
    const perWeek = Math.max(...Array.from({ length: p.weeks }, (_, w) => p.days.filter((d) => d.week === w + 1).length), 1);
    setImported({ name: p.name, sessions: p.days.length, weeks: p.weeks, perWeek, sent: false, saved: false });
    say(msg);
  };
  const sendImported = () => {
    if (!imported) return;
    store.sendMessage("coach", `Your new programme “${imported.name}” is ready in the app: ${imported.perWeek} session${imported.perWeek === 1 ? "" : "s"} a week${imported.weeks > 1 ? ` for ${imported.weeks} weeks` : ""}. Open Train to see your first session, and message me with any questions.`);
    baselines.current = {};
    setImported({ ...imported, sent: true });
    say(`Sent · ${first} can start ${imported.name} now`);
  };
  const saveImported = async () => {
    if (!imported) return;
    try {
      await (live ? liveTemplates(live.db) : demoTemplates()).save(toTemplate(store.get().program, imported.name));
      setImported({ ...imported, saved: true });
      say(`Saved “${imported.name}” to your templates, ready for other clients`);
    } catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  const pdfInput = <input ref={fileRef} type="file" accept="application/pdf,.pdf,image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setImporting(f); e.target.value = ""; }} />;
  const importSheet = importing && (
    <ImportPdf
      file={importing === "text" ? null : importing}
      workout={workout}
      wholeOnly={status !== "ready"}
      onClose={() => { setImporting(null); setAiDraft(null); }}
      onApply={(next, msg) => { edit(() => next); setImporting(null); setAiDraft(null); say(msg); }}
      onProgram={bringInProgram}
      initialText={aiDraft?.body}
      sourceLabel={aiDraft ? `${aiDraft.source} draft` : undefined}
      before={aiDraft && aiChange(aiDraft) && status === "ready" ? program : undefined}
      changeNote={aiDraft ? aiChange(aiDraft) ?? undefined : undefined}
    />
  );
  if (libPage) {
    return (
      <ExerciseLibrary
        start={libPage.tab}
        startName={libPage.name}
        say={say}
        onBack={() => setLibPage(null)}
        onUse={status === "ready" ? (ex) => { add(ex); setLibPage(null); } : undefined}
        onUseMany={status === "ready" ? (list) => { list.forEach((ex) => add(ex)); setLibPage(null); say(`${list.length} exercise${list.length === 1 ? "" : "s"} added`); } : undefined}
      />
    );
  }
  if (mode === "live" && !clientName) {
    return <Empty title="No clients yet" body="Invite your first client, then build their programme here." action="Invite a client" onAction={onInvite} />;
  }
  if (status === "loading") return <Empty title="Loading programme…" body={`Fetching ${first}'s programme.`} />;
  if (status === "error") return <Empty title="Couldn't load the programme" body={error ?? "Unknown error"} />;
  const who = <ClientSwitch live={live} />;
  if (status === "no-program") {
    return (
      <>
        {who}
        <Empty title={`${first} has no programme yet`} body="Bring in a programme you already have as a PDF (even a scan), a photo or text, start from a template (yours or an APEX starter), or from the Foundations day. Then edit it here. Changes save as you type." action="Import a PDF programme" onAction={() => fileRef.current?.click()} secondary="Choose a template" onSecondary={() => setTemplatesOpen(true)} />
        <div className="row full" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn ghost sm pb-cop" onClick={() => setPlanOpen(true)}>Describe {first}, get a plan</button>
          <button className="btn ghost sm" onClick={() => setImporting("text")}>Paste or speak a programme</button>
          <button className="btn ghost sm" onClick={() => void (store as { createProgram?: () => Promise<void> }).createProgram?.()}>Start with Foundations</button>
        </div>
        <AiDraftsCard live={live} onOpen={openDraft} refresh={draftsNonce} say={say} />
        {pdfInput}
        {importSheet}
        {templatesOpen && <Templates live={live} say={say} onClose={() => setTemplatesOpen(false)} />}
        {planOpen && <PlanBuilder live={live} say={say} onClose={() => setPlanOpen(false)} />}
      </>
    );
  }

  return (
    <div
      className={`full bld ${fileOver ? "file-over" : ""}`}
      onDragOver={onPageOver}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFileOver(false); }}
      onDrop={onPageDrop}
    >
      <aside className="bld-side card flat"><LibraryPanel onAdd={(ex) => add(ex)} onOpenLibrary={() => setLibPage({ tab: "apex" })} /></aside>
      <section className="bld-main">
      {who}
      <ProgramBar startBlock={start === "block"} say={say} onTemplates={() => setTemplatesOpen(true)} onCopilot={() => setCopilotOpen(true)} onPlan={() => setPlanOpen(true)} onCopyTo={live && (live.clients?.length ?? 0) > 1 ? () => setCopyOpen(true) : undefined} onShelf={coaching ? () => setShelfOpen(true) : undefined} askAi={clientName ? <AskAi live={live} asks={(d) => clientAsks(clientName, d)} about={clientName} say={say} compact /> : undefined} />
      {shelfOpen && <ShelfSheet onClose={() => setShelfOpen(false)} say={say} />}
      {copyOpen && live && <CopyToClients live={live} say={say} onClose={() => setCopyOpen(false)} />}
      <AiDraftsCard live={live} onOpen={openDraft} refresh={draftsNonce} say={say} program={status === "ready" ? program : undefined} />
      {"hasPlanColumns" in store && !(store as { hasPlanColumns: () => boolean }).hasPlanColumns() && workout.items.some((x) => x.setPlan || x.blockStyle) && (
        <div className="card" style={{ background: "var(--warn-soft)", borderColor: "var(--warn)", padding: "10px 12px" }}>
          <span className="small" style={{ color: "var(--text)" }}>Per-set targets and circuits are only kept on this screen until the programme builder SQL is run in Supabase.</span>
        </div>
      )}
      {"hasNoteColumn" in store && !(store as { hasNoteColumn: () => boolean }).hasNoteColumn() && workout.items.some((x) => x.note) && (
        <div className="card" style={{ background: "var(--warn-soft)", borderColor: "var(--warn)", padding: "10px 12px" }}>
          <span className="small" style={{ color: "var(--text)" }}>Exercise notes are only kept on this screen until the exercise notes SQL is run in Supabase.</span>
        </div>
      )}
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div><div className="eyebrow">{clientName} · Week {workout.week} of {workout.ofWeeks}{"\u00a0· "}{DAY_NAMES[openDay?.dayIndex ?? 0]}</div><h1 className="h1" style={{ fontSize: 22 }}>{workout.name.replace(/ · /g, "\u00a0· ")}</h1></div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn ghost sm bld-pdfbtn" onClick={() => fileRef.current?.click()}><Icons.file width={16} height={16} />Import PDF</button>
          <button className="btn ghost sm bld-pdfbtn" style={{ whiteSpace: "nowrap" }} onClick={() => setImporting("text")}>Paste or speak</button>
          <button className="btn ghost sm" style={{ whiteSpace: "nowrap" }} onClick={() => setAiOpen(true)}>Progress it</button>
        </div>
        {pdfInput}
      </div>
      {imported && (
        <div className="card imp-ready" role="status">
          <div className="grow">
            <div className="eyebrow">Imported · ready for {first}</div>
            <div className="h3">{imported.name}</div>
            <div className="tiny">{imported.sessions} session{imported.sessions === 1 ? "" : "s"}{imported.weeks > 1 ? ` over ${imported.weeks} weeks` : ""}, laid out in APEX with demos, timers and logging. Check each day above, then send it.</div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button className="btn act sm" disabled={imported.sent} onClick={sendImported}><Icons.send width={14} height={14} /> {imported.sent ? `Sent to ${first}` : `Send to ${first}`}</button>
            <button className="btn ghost sm" disabled={imported.saved} onClick={() => void saveImported()}>{imported.saved ? "Saved as template" : "Save as template"}</button>
            <button className="iconbtn" aria-label="Hide" onClick={() => setImported(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="bld-quick" style={{ position: "relative" }}>
        <input id="exsearch" className="field" placeholder='Add exercise: try "rdl", "hinge" or "cable"' value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        {q && (
          <div className="card flat list" style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 6px)", zIndex: 30, boxShadow: "0 12px 30px rgba(0,0,0,.3)" }}>
            {hits.length === 0 && (library.ready
              ? <button className="hit" onClick={() => { setLibPage({ tab: "create", name: q.trim() }); setQ(""); }}><div className="grow small">No match for “{q}”.</div><span className="btn ghost sm"><Icons.plus width={12} height={12} /> Create “{q.trim()}”</span></button>
              : <div className="hit small">No match for “{q}”.</div>)}
            {hits.map(({ exercise: e, matchedAlias }) => (
              <button key={e.id} className="hit" onClick={() => add(e)}>
                <div className="grow">
                  <div className="h3">{highlight(e.name, q)}</div>
                  <div className="tiny">{e.pattern} · {e.equipment}{matchedAlias ? ` · matched “${matchedAlias}”` : ""}</div>
                </div>
                <span className="btn act sm">Add</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!q && (
        <div className="chips">
          <button className="chip bld-libchip" onClick={() => setLibOpen(true)}><Icons.plus width={12} height={12} />Browse library</button>
          <button className="chip" onClick={() => setLibPage({ tab: "apex" })}><Icons.library width={12} height={12} />Exercise library</button>
          <button className="chip bld-libchip" onClick={() => fileRef.current?.click()}><Icons.file width={12} height={12} />Import PDF</button>
          <button className="chip bld-libchip" onClick={() => setImporting("text")}>Paste or speak</button>
          <span className="tiny" style={{ alignSelf: "center" }}>Recent:</span>
          {RECENT_IDS.map((id) => <button key={id} className="chip" onClick={() => add(exerciseById(id))}>+ {exerciseById(id).name}</button>)}
        </div>
      )}

      <div
        ref={listRef}
        className={`card flat list bld-list ${dropAt !== null ? "dragging" : ""} ${dropAt !== null && dropAt >= workout.items.length ? "drop-end" : ""}`}
        onDragOver={onListOver}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null); }}
        onDrop={onListDrop}
      >
        {workout.items.length === 0 && (
          <div className="bld-empty">
            <b>Drag movements here</b>
            <span className="small">From the library, or drop a PDF or photo of a programme anywhere on this page. Search above works too.</span>
          </div>
        )}
        {workout.items.map((it, i) => {
          const ex = exerciseFor(it);
          const e1rm = estimatedOneRepMax(parseLastTime(it.lastTime));
          const warm = isWarmup(it);
          const linked = !warm && workout.items[i - 1]?.group[0] === it.group[0];
          const block = blockAt(workout.items, i);
          const circuit = it.blockStyle === "circuit";
          const vary = !!it.setPlan;
          const stalled = plateaus.find((p) => p.exercise.id === it.exerciseId);
          return (
            <Fragment key={it.key}>
            {warm && block.start === i && (
              <div className="bld-block warmup">
                <span className="grp" style={{ width: 28 }}>W</span>
                <b>Warm-up</b>
                <span className="tiny">{block.items.length} move{block.items.length === 1 ? "" : "s"}, before set 1. Reps, or time such as 40s</span>
              </div>
            )}
            {!warm && block.start === i && block.items.length > 1 && (
              <div className={`bld-block ${circuit ? "circuit" : ""}`}>
                <span className="grp" style={{ width: 28 }}>{it.group[0]}</span>
                <b>{blockLabel(block.items)}</b>
                <span className="tiny">{block.items.length} exercises{circuit ? ", station to station, rest after each round" : ", back to back"}</span>
                <span className="grow" />
                {circuit && (
                  <label className="bld-rounds">Rounds<input inputMode="numeric" value={it.sets} onChange={(e) => edit((w) => setRounds(w, it.key, Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 1)))} /></label>
                )}
                <button className={`chip ${circuit ? "on" : ""}`} aria-pressed={circuit} onClick={() => { edit((w) => setCircuit(w, it.key, !circuit)); say(circuit ? "Back to a linked set" : "Running as a circuit"); }}>Circuit</button>
              </div>
            )}
            <div
              data-row
              className={`bld-row ${dropAt === i ? "drop-before" : ""} ${fresh === it.key ? "fresh" : ""}`}
              draggable={armed === it.key}
              data-lifted={armed === it.key && dropAt !== null ? "" : undefined}
              onDragStart={(e) => { e.dataTransfer.setData(ITEM_MIME, it.key); e.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={() => { setArmed(null); setDropAt(null); }}
              onAnimationEnd={() => setFresh(null)}
            >
              <div className="row" style={{ gap: 10 }}>
                <button
                  className="bld-handle"
                  aria-label={`Move ${ex.name}. Drag, or use the arrow keys`}
                  onPointerDown={(e) => {
                    if (e.pointerType === "mouse") { setArmed(it.key); return; }
                    // Touch screens don't drag natively: follow the finger and drop where it lifts.
                    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
                    setArmed(it.key);
                  }}
                  onPointerMove={(e) => { if (e.pointerType !== "mouse" && armed === it.key) setDropAt(indexAt(e.clientY)); }}
                  onPointerUp={(e) => {
                    if (e.pointerType !== "mouse" && armed === it.key && dropAt !== null) move(it.key, dropAt);
                    setArmed(null);
                    setDropAt(null);
                  }}
                  onPointerCancel={() => { setArmed(null); setDropAt(null); }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); move(it.key, i - 1); }
                    if (e.key === "ArrowDown" && i < workout.items.length - 1) { e.preventDefault(); move(it.key, i + 2); }
                  }}
                ><Icons.grip width={14} height={14} /></button>
                <span className="grp" style={{ width: 28 }}>{it.group}</span>
                <div className="grow"><div className="h3">{ex.name}</div><div className="tiny">{ex.pattern} · {ex.equipment}{isSuperset(it) ? ` · ${circuit ? "station" : "linked"} ${it.group.slice(1)}` : ""}</div></div>
                <button className="btn ghost sm" onClick={() => setSwapping(it)}>Swap</button>
                <button className="iconbtn" aria-label={`Remove ${ex.name}`} onClick={() => edit((w) => removeItem(w, it.key))}>×</button>
              </div>
              <div className="mini">
                <label>{circuit ? "Rounds" : "Sets"}<input id={`s-${it.key}`} inputMode="numeric" value={it.sets} onChange={(e) => { const n = Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 1); edit((w) => (circuit ? setRounds(w, it.key, n) : updateItem(w, it.key, { sets: n }))); }} /></label>
                <label>{circuit ? "Reps / time" : "Reps"}<input id={`r-${it.key}`} value={vary ? "per set" : it.reps} disabled={vary} onChange={(e) => upd(it.key, { reps: e.target.value })} /></label>
                <label>{u.weight}<input id={`k-${it.key}`} inputMode="decimal" value={vary ? "per set" : u.w(it.kg)} disabled={vary} title="Type a percentage such as 75% to load from the estimated 1RM" onChange={(e) => setKg(it, e.target.value)} /></label>
                <label>RPE<input id={`p-${it.key}`} inputMode="decimal" value={it.rpe} onChange={(e) => upd(it.key, { rpe: Number(e.target.value) || 0 })} /></label>
                <label>Rest s<input id={`t-${it.key}`} inputMode="numeric" value={it.restSeconds} onChange={(e) => upd(it.key, { restSeconds: Number(e.target.value) || 0 })} /></label>
              </div>
              {vary && (
                <div className="bld-sets">
                  {setTargets(it).map((t, n) => (
                    <div key={n} className="bld-set">
                      <span className="tiny num">Set {n + 1}</span>
                      <label>Reps<input value={t.reps} onChange={(e) => edit((w) => updateItem(w, it.key, updateSetTarget(it, n, { reps: e.target.value })))} aria-label={`Set ${n + 1} reps`} /></label>
                      <label>{u.weight}<input inputMode="decimal" value={u.w(t.kg)} onChange={(e) => edit((w) => updateItem(w, it.key, updateSetTarget(it, n, { kg: u.toKg(Number(e.target.value.replace(",", ".")) || 0) })))} aria-label={`Set ${n + 1} ${u.weight}`} /></label>
                    </div>
                  ))}
                </div>
              )}
              {(it.note !== undefined || notesOpen[it.key]) && (
                <label className="bld-note">
                  <span className="tiny">Note for the client</span>
                  <input id={`n-${it.key}`} maxLength={300} placeholder="e.g. each side · tempo 3-1-1 · pause at the bottom" value={it.note ?? ""}
                    onChange={(e) => upd(it.key, { note: e.target.value || undefined })} />
                </label>
              )}
              {plateauOpen === it.exerciseId && stalled && <PlateauFixes plateau={stalled} say={say} onDone={() => setPlateauOpen(null)} />}
              <div className="bld-foot">
                <span className="tiny">Last time: <span className="num">{u.kt(it.lastTime)}</span>{e1rm ? <> · e1RM <span className="num">{u.fw(e1rm)}</span></> : null}</span>
                <span className="row" style={{ gap: 6 }}>
                  {stalled && <button className="chip plat-chip" aria-expanded={plateauOpen === it.exerciseId} onClick={() => setPlateauOpen(plateauOpen === it.exerciseId ? null : it.exerciseId)} title={stalled.reason}>Stalled</button>}
                  {it.note === undefined && !notesOpen[it.key] && <button className="chip bld-ss" onClick={() => setNotesOpen((o) => ({ ...o, [it.key]: true }))} title="A short note the client sees with this exercise">+ Note</button>}
                  <button className={`chip bld-ss ${vary ? "on" : ""}`} aria-pressed={vary} onClick={() => edit((w) => updateItem(w, it.key, setVarySets(it, !vary)))} title="Different reps and kg on each set: pyramids, top set and back-offs">{vary ? "Per set ✓" : "Per set"}</button>
                  <button className={`chip bld-ss ${warm ? "on" : ""}`} aria-pressed={warm} onClick={() => { edit((w) => toggleWarmup(w, it.key)); say(warm ? `${ex.name} moved back into the session` : `${ex.name} added to the warm-up`); }} title={warm ? "Move back into the main session" : "Run this before set 1, as part of the warm-up"}>{warm ? "Warm-up ✓" : "+ Warm-up"}</button>
                  {i > 0 && !warm && !isWarmup(workout.items[i - 1] ?? it) && (
                    <button className={`chip bld-ss ${linked ? "on" : ""}`} aria-pressed={linked} onClick={() => edit((w) => toggleSuperset(w, it.key))} title={linked ? "Unlink from the exercise above" : "Link with the exercise above: superset, tri-set, giant set or circuit"}>
                      {linked ? "Linked ✓" : "+ Link above"}
                    </button>
                  )}
                </span>
              </div>
            </div>
            </Fragment>
          );
        })}
      </div>
      <div className="row">
        <button className="btn ghost" style={{ flex: 1 }} onClick={duplicateDay}>Duplicate day</button>
        <button className="btn act" style={{ flex: 1.4 }} onClick={() => { if (changes.length) setPublishing(true); else say(`Published · ${first}'s app updated`); }}>Publish to client{changes.length ? ` · ${changes.length} change${changes.length === 1 ? "" : "s"}` : ""}</button>
      </div>
      <p className="tiny" style={{ margin: 0 }}>Edits save to {first}'s programme as you type{mode === "demo" ? ". Open the client app to see them" : " and show in their app straight away"}. Drag the dots to reorder. Type a percentage such as 75% in kg to load from the estimated 1RM.</p>
      </section>

      {fileOver && <div className="bld-filedrop" aria-hidden><Icons.file width={28} height={28} /><b>Drop the PDF or photo to import it</b><span className="small">You review every exercise before it's added</span></div>}

      {templatesOpen && <Templates live={live} say={say} onClose={() => setTemplatesOpen(false)} />}

      {libOpen && (
        <Sheet onClose={() => setLibOpen(false)} label="Movement library">
          <LibraryPanel onAdd={(ex) => add(ex)} inSheet onOpenLibrary={() => { setLibOpen(false); setLibPage({ tab: "apex" }); }} />
          <button className="btn ghost block" onClick={() => setLibOpen(false)}>Done</button>
        </Sheet>
      )}

      {swapping && (
        <Sheet onClose={() => setSwapping(null)} label="Swap exercise">
          <div><div className="eyebrow">Swap {exerciseFor(swapping).name}</div><h2 className="h2">Same pattern, {first}'s equipment</h2></div>
          <div className="card flat list">
            {alternativesFor(exerciseFor(swapping)).map((a) => (
              <button key={a.id} className="li" onClick={() => { edit((w) => swapExercise(w, swapping.key, a.id)); setSwapping(null); say(`Swapped to ${a.name}`); }}>
                <div className="grow"><div className="h3">{a.name}</div><div className="small">{a.equipment} · {a.muscles.join(", ")}</div></div>
                <span className="btn act sm">Use</span>
              </button>
            ))}
          </div>
          <button className="btn ghost block" onClick={() => setSwapping(null)}>Cancel</button>
        </Sheet>
      )}

      {publishing && (
        <PlanUpdateSheet
          first={first}
          workoutName={workout.name}
          changes={changes}
          onClose={() => setPublishing(false)}
          onSkip={() => { published(); say(`Published · ${first}'s app updated`); }}
          onSend={(msg) => { store.sendMessage("coach", msg); published(); say(`Published · ${first} can see what changed and why`); }}
        />
      )}

      {copilotOpen && <Copilot onClose={() => setCopilotOpen(false)} say={say} />}
      {planOpen && <PlanBuilder live={live} say={say} onClose={() => setPlanOpen(false)} />}

      {aiOpen && (
        <AiAdjust
          workout={workout}
          onClose={() => setAiOpen(false)}
          onApply={(next, msg) => { edit(() => next); setAiOpen(false); say(msg); }}
        />
      )}

      {importSheet}
    </div>
  );
}

function Empty({ title, body, action, onAction, secondary, onSecondary }: { title: string; body: string; action?: string; onAction?: () => void; secondary?: string; onSecondary?: () => void }) {
  return (
    <div className="card full" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 22 }}>
      <h1 className="h1" style={{ fontSize: 22 }}>{title}</h1>
      <p className="sub" style={{ margin: 0 }}>{body}</p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {action && <button className="btn act" onClick={onAction}>{action}</button>}
        {secondary && <button className="btn ghost" onClick={onSecondary}>{secondary}</button>}
      </div>
    </div>
  );
}

/**
 * Live coaches with more than one client switch who they are programming for right here,
 * and step to the next client without going back through Clients (TrueCoach-style programming day).
 */
function ClientSwitch({ live }: { live?: CoachLiveProps }) {
  const clients = live?.clients ?? [];
  if (!live || clients.length < 2) return null;
  const at = Math.max(0, clients.findIndex((c) => c.id === live.activeClientId));
  const next = clients[(at + 1) % clients.length]!;
  return (
    <div className="bld-who full">
      <label className="bld-who-pick">
        <span className="eyebrow">Programming for</span>
        <select className="field" value={clients[at]?.id ?? ""} onChange={(e) => live.setActiveClientId(e.target.value)} aria-label="Client to programme">
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <button className="btn ghost sm" onClick={() => live.setActiveClientId(next.id)} title={`Open ${next.name}'s programme`}>Next: {next.name.split(" ")[0]}<Icons.forward width={15} height={15} aria-hidden="true" /></button>
    </div>
  );
}
