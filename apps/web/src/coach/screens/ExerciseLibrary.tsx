import {
  BODY_AREAS, DIFFICULTIES, EQUIPMENT, EXERCISES, PATTERNS, TRAINING_TYPES, draftFrom, exerciseById, formatBytes, formatSeconds, type DemoVideo, type UploadedVideo, exerciseDraftProblem, emptyDraft, exerciseNameFromTitle, filterExercises, lines,
  folderCounts, inFolder, ownExercises, sourceOf, type FolderPick, youtubeId, youtubeStart, youtubeThumb, type Exercise, type ExerciseDraft, type ExerciseFilter, type YoutubeInfo,
} from "@apex/core";
import { BackLink, ExerciseThumb, Icons, SourceTag, YoutubePlayer } from "@apex/ui";
import { useEffect, useMemo, useState } from "react";
import { youtubeInfo } from "../../data/exerciseLibrary";
import { useExerciseLibrary, useExercisesVersion } from "../exerciseLibraryContext";
import { ExerciseFilters } from "./ExerciseFilters";
import { BulkBar, FolderBar, FolderSelect } from "./ExerciseFolders";
import { StorageMeter, VideoUpload } from "./VideoUpload";

const exerciseByIdSafe = (id: number) => { try { return exerciseById(id); } catch { return null; } };

export type LibraryTab = "apex" | "mine" | "gym" | "youtube" | "upload" | "create";

const TABS: { id: LibraryTab; label: string; icon: keyof typeof Icons }[] = [
  { id: "apex", label: "APEX library", icon: "library" },
  { id: "mine", label: "My exercises", icon: "heart" },
  { id: "gym", label: "Gym library", icon: "clients" },
  { id: "youtube", label: "YouTube exercise", icon: "linkVideo" },
  { id: "upload", label: "Upload video", icon: "upload" },
  { id: "create", label: "Create exercise", icon: "plus" },
];
const PAGE = 60;

/** The trainer's exercise library: browse APEX, keep your own, add a YouTube demo, or write an exercise from scratch.
    Opened from the Builder; "Add to workout" puts an exercise straight into the day being built. */
export function ExerciseLibrary({ onBack, onUse, onUseMany, say, start = "apex", startName = "" }: {
  onBack: () => void;
  onUse?: (e: Exercise) => void;
  /** Adds several picked exercises to the day being built, in the order shown. */
  onUseMany?: (list: Exercise[]) => void;
  say: (m: string) => void;
  start?: LibraryTab;
  /** Pre-fills the create form, e.g. from a Builder search with no match. */
  startName?: string;
}) {
  const lib = useExerciseLibrary();
  const v = useExercisesVersion();
  const [tab, setTab] = useState<LibraryTab>(start);
  const [open, setOpen] = useState<Exercise | null>(null);
  const [editing, setEditing] = useState<{ id: number | null; draft: ExerciseDraft } | null>(
    start === "create" || start === "youtube" || start === "upload" ? { id: null, draft: emptyDraft(startName) } : null,
  );
  // Registered exercises include gym colleagues' shared ones: "own" is only yours.
  const registered = useMemo(() => ownExercises(), [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = useMemo(() => registered.filter((e) => !e.teamFrom), [registered]);
  const team = useMemo(() => registered.filter((e) => !e.archived && (e.teamFrom || e.shared)), [registered]);
  // Open at the top, and back to the top on every change of view.
  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab, open, editing === null]);
  const mineCount = own.filter((e) => !e.archived).length + lib.saved.size;

  const go = (t: LibraryTab) => {
    setTab(t);
    setOpen(null);
    setEditing(t === "create" || t === "youtube" || t === "upload" ? { id: null, draft: emptyDraft() } : null);
  };
  const saved = (e: Exercise, verb: string) => {
    setEditing(null);
    setTab("mine");
    setOpen(e);
    say(`${e.name} ${verb}`);
  };

  if (!lib.ready) {
    return (
      <div className="full xl">
        <BackLink onClick={onBack}>Back to the builder</BackLink>
        <div className="card"><h2 className="h2">Your exercise library is one step away</h2><p className="small">Run the exercise library SQL step in Supabase, then reload. Until then the APEX library works as before in the Builder.</p></div>
      </div>
    );
  }

  return (
    <div className="full xl">
      <BackLink onClick={onBack}>Back to the builder</BackLink>
      <div className="xl-top">
        <div>
          <div className="eyebrow">Exercises</div>
          <h1 className="h1" style={{ marginTop: 4 }}>Exercise library</h1>
          <p className="small" style={{ margin: "4px 0 0" }}>{EXERCISES.length} APEX movements, plus everything you create, link or save. Only you and your clients see your own.</p>
        </div>
      </div>
      <nav className="xl-tabs" aria-label="Exercise library">
        {TABS.filter((t) => t.id !== "gym" || !!lib.gym).map((t) => {
          const Ico = Icons[t.icon] as (p: { width: number; height: number }) => JSX.Element;
          return (
            <button key={t.id} className={`xl-tab${tab === t.id ? " on" : ""}`} aria-current={tab === t.id ? "page" : undefined} onClick={() => go(t.id)}>
              <Ico width={16} height={16} />{t.label}{t.id === "mine" && <span className="tiny num">{mineCount}</span>}{t.id === "gym" && <span className="tiny num">{team.length}</span>}
            </button>
          );
        })}
      </nav>

      {editing ? (
        <ExerciseForm
          key={`${tab}:${editing.id ?? "new"}`}
          first={tab === "youtube" ? "youtube" : tab === "upload" ? "upload" : "details"}
          initial={editing.draft}
          initialPreview={editing.id !== null ? exerciseByIdSafe(editing.id)?.video ?? null : null}
          editingId={editing.id}
          onCancel={() => { setEditing(null); if (tab === "create" || tab === "youtube" || tab === "upload") setTab("mine"); }}
          onSave={async (d) => {
            const e = editing.id === null ? await lib.api.create(d) : await lib.api.update(editing.id, d);
            saved(e, editing.id === null ? "is in My exercises" : "saved");
          }}
        />
      ) : open ? (
        <ExerciseDetail
          exercise={open}
          onBack={() => setOpen(null)}
          onUse={onUse}
          onEdit={(e) => setEditing({ id: sourceOf(e) === "apex" || e.teamFrom ? null : e.id, draft: draftFrom(e) })}
          onDuplicate={async (e) => saved(await lib.api.duplicate(e), "copied")}
          onArchive={async (e, a) => { await lib.api.setArchived(e.id, a); setOpen({ ...e, archived: a }); say(a ? `${e.name} archived. Old workouts still show it.` : `${e.name} is back in your library`); }}
          onDelete={async (e) => { const r = await lib.api.remove(e.id); setOpen(null); say(r === "deleted" ? `${e.name} deleted` : `${e.name} is used in a workout, so it's archived instead`); }}
          say={say}
        />
      ) : tab === "gym" ? (
        <>
          <p className="small" style={{ margin: 0 }}>Exercises the trainers at <b>{lib.gym}</b> share with each other. Add any of them to a workout, or make your own copy to change. Tick "Share with my gym" on your own exercises to add them here.</p>
          <Browse list={team} onOpen={setOpen} empty="Nothing shared yet. Open one of your exercises, choose Edit and tick Share with my gym." />
        </>
      ) : tab === "apex" ? (
        <Browse list={EXERCISES} onOpen={setOpen} empty="No APEX movement matches." />
      ) : (
        <MyExercises own={own} onOpen={setOpen} onCreate={() => go("create")} onYoutube={() => go("youtube")} onUpload={lib.videos ? () => go("upload") : undefined} onUseMany={onUseMany} say={say} />
      )}
    </div>
  );
}

/* ───────────── browsing ───────────── */

/** Picking several exercises at once (My exercises). */
interface Picking {
  picked: ReadonlySet<number>;
  toggle: (e: Exercise) => void;
  setAll: (list: Exercise[]) => void;
}

function Browse({ list, onOpen, empty, showSource = false, picking }: { list: Exercise[]; onOpen: (e: Exercise) => void; empty: string; showSource?: boolean; picking?: Picking }) {
  const lib = useExerciseLibrary();
  const [filter, setFilter] = useState<ExerciseFilter>({ area: "All" });
  const [shown, setShown] = useState(PAGE);
  const rows = useMemo(() => filterExercises(list, { ...filter, saved: lib.saved }), [list, filter, lib.saved]);
  return (
    <>
      <ExerciseFilters filter={filter} set={(f) => { setFilter(f); setShown(PAGE); }} showSource={showSource} />
      <div className="row" style={{ gap: 10, alignItems: "center" }}>
        <span className="tiny num">{rows.length} exercise{rows.length === 1 ? "" : "s"}</span>
        {picking && rows.length > 0 && (rows.every((e) => picking.picked.has(e.id))
          ? <button className="link small" onClick={() => picking.setAll([])}>Clear selection</button>
          : <button className="link small" onClick={() => picking.setAll(rows)}>Select all {rows.length}</button>)}
      </div>
      {rows.length === 0 ? <div className="xl-empty small">{empty}</div> : (
        <div className="xl-grid">
          {rows.slice(0, shown).map((e) => <Card key={e.id} e={e} onOpen={picking ? picking.toggle : onOpen} picked={picking ? picking.picked.has(e.id) : undefined} />)}
        </div>
      )}
      {rows.length > shown && <button className="btn ghost" style={{ alignSelf: "center" }} onClick={() => setShown((s) => s + PAGE)}>Show more</button>}
    </>
  );
}

function Card({ e, onOpen, picked }: { e: Exercise; onOpen: (e: Exercise) => void; /** Set while picking several. */ picked?: boolean }) {
  const lib = useExerciseLibrary();
  const apex = sourceOf(e) === "apex";
  const on = lib.saved.has(e.id);
  const picking = picked !== undefined;
  const folder = lib.folders?.find((f) => f.id === lib.filed.get(e.id));
  return (
    <div className={`xl-card${e.archived ? " archived" : ""}${picked ? " picked" : ""}`} role={picking ? "checkbox" : "button"} aria-checked={picking ? picked : undefined} tabIndex={0}
      onClick={() => onOpen(e)} onKeyDown={(k) => { if (k.key === "Enter" || (picking && k.key === " ")) { k.preventDefault(); onOpen(e); } }}>
      {picking && <span className="xl-tick" aria-hidden><Icons.check width={14} height={14} /></span>}
      {apex && !picking && (
        <button className={`xl-heart${on ? " on" : ""}`} aria-pressed={on} aria-label={on ? `Remove ${e.name} from My exercises` : `Save ${e.name} to My exercises`}
          onClick={(ev) => { ev.stopPropagation(); void lib.toggleSaved(e.id).catch(() => {}); }}>
          <Icons.heart width={15} height={15} />
        </button>
      )}
      <ExerciseThumb exercise={e} size="lg" />
      <div className="xl-body">
        <span className="xl-name">{e.name}</span>
        <span className="xl-meta">{e.category} · {e.equipment}</span>
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}><SourceTag exercise={e} />{e.archived && <span className="xl-src">Archived</span>}{folder && <span className="xl-src xl-infolder"><Icons.folder width={10} height={10} />{folder.name}</span>}</span>
      </div>
    </div>
  );
}

function MyExercises({ own, onOpen, onCreate, onYoutube, onUpload, onUseMany, say }: {
  own: Exercise[];
  onOpen: (e: Exercise) => void;
  onCreate: () => void;
  onYoutube: () => void;
  onUpload?: () => void;
  onUseMany?: (list: Exercise[]) => void;
  say: (m: string) => void;
}) {
  const lib = useExerciseLibrary();
  const [archived, setArchived] = useState(false);
  const [pick, setPick] = useState<FolderPick>("all");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const savedApex = useMemo(() => EXERCISES.filter((e) => lib.saved.has(e.id)), [lib.saved]);
  const live = useMemo(() => [...own.filter((e) => !e.archived), ...savedApex], [own, savedApex]);
  const base = archived ? own.filter((e) => e.archived).map((e) => ({ ...e, archived: false })) : live;
  // A folder that was deleted elsewhere falls back to All.
  const folderPick = pick !== "all" && pick !== "none" && !lib.folders?.some((f) => f.id === pick) ? "all" : pick;
  const list = lib.folders && !archived ? inFolder(base, lib.filed, folderPick) : base;
  const counts = useMemo(() => folderCounts(live, lib.filed), [live, lib.filed]);
  const unfiled = live.filter((e) => !lib.filed.has(e.id)).length;
  const byId = new Map(base.map((e) => [e.id, e]));
  const pickedList = [...picked].map((id) => byId.get(id)).filter((e): e is Exercise => !!e);
  const stop = () => { setSelecting(false); setPicked(new Set()); };
  const picking: Picking | undefined = selecting ? {
    picked,
    toggle: (e) => setPicked((p) => { const n = new Set(p); if (n.has(e.id)) n.delete(e.id); else n.add(e.id); return n; }),
    setAll: (rows) => setPicked(new Set(rows.map((e) => e.id))),
  } : undefined;
  if (!own.length && !savedApex.length) {
    return (
      <div className="xl-empty">
        <h2 className="h2">Your own library starts here</h2>
        <p className="small" style={{ margin: 0, maxWidth: 440 }}>Create an exercise, link a YouTube demo, or tap the heart on any APEX movement to keep it here. Everything you add shows in the Builder.</p>
        <div className="xl-actions"><button className="btn act" onClick={onCreate}><Icons.plus width={14} height={14} /> Create exercise</button><button className="btn ghost" onClick={onYoutube}><Icons.linkVideo width={14} height={14} /> Add from YouTube</button>{onUpload && <button className="btn ghost" onClick={onUpload}><Icons.upload width={14} height={14} /> Upload a video</button>}</div>
      </div>
    );
  }
  return (
    <>
      {lib.videos && <StorageMeter />}
      {lib.folders && !archived && <FolderBar pick={folderPick} setPick={(p) => { setPick(p); setPicked(new Set()); }} counts={counts} total={live.length} unfiled={unfiled} say={say} />}
      <div className="row" style={{ justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
        {!selecting && <button className="chip" onClick={() => setSelecting(true)}><Icons.select width={12} height={12} /> Select</button>}
        {own.some((e) => e.archived) && (
          <button className={`chip ${archived ? "on" : ""}`} aria-pressed={archived} onClick={() => { setArchived((a) => !a); setPicked(new Set()); }}><Icons.archive width={12} height={12} /> {archived ? "Showing archived" : "Archived"}</button>
        )}
      </div>
      {selecting && (
        <BulkBar picked={pickedList} archivedView={archived} say={say} onClear={() => setPicked(new Set())} onDone={stop}
          onUseMany={onUseMany && ((l) => { onUseMany(l); stop(); })} />
      )}
      <Browse key={`${archived}:${folderPick}`} list={list} onOpen={(e) => onOpen(own.find((o) => o.id === e.id) ?? e)} empty={folderPick === "all" ? "Nothing here matches." : "Nothing in this folder yet. Tap Select, pick exercises, then Move to folder."} showSource picking={picking} />
    </>
  );
}

/* ───────────── one exercise ───────────── */

function ExerciseDetail({ exercise: e, onBack, onUse, onEdit, onDuplicate, onArchive, onDelete, say }: {
  exercise: Exercise;
  onBack: () => void;
  onUse?: (e: Exercise) => void;
  onEdit: (e: Exercise) => void;
  onDuplicate: (e: Exercise) => Promise<void>;
  onArchive: (e: Exercise, archived: boolean) => Promise<void>;
  onDelete: (e: Exercise) => Promise<void>;
  say: (m: string) => void;
}) {
  const lib = useExerciseLibrary();
  const apex = sourceOf(e) === "apex";
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true); setError(null);
    try { await fn(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const on = lib.saved.has(e.id);
  return (
    <div className="card xl-detail">
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <BackLink onClick={onBack}>All exercises</BackLink>
        {e.youtubeId ? <YoutubePlayer id={e.youtubeId} title={e.name} />
          : e.video ? <video className="xl-yt" style={{ objectFit: "cover" }} src={e.video.src} poster={e.video.poster} autoPlay muted loop playsInline controls preload="metadata" aria-label={`${e.name} demonstration`} />
          : <div className="xl-novideo"><Icons.video width={22} height={22} /><span className="small">No video yet</span>{!apex && !e.teamFrom && <button className="link small" onClick={() => onEdit(e)}>Add a video</button>}</div>}
        {e.upload && e.video && <p className="xl-note" style={{ margin: 0 }}>Your own clip · {formatSeconds(e.upload.seconds)} · {formatBytes(e.upload.bytes)} · <a href={e.video.src} target="_blank" rel="noreferrer" download>Download</a></p>}
        {e.youtubeId && <p className="xl-note" style={{ margin: 0 }}>Plays in YouTube's own player. If the owner removes it, the exercise stays and the video shows as unavailable.</p>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}><SourceTag exercise={e} />{e.difficulty && <span className="xl-src">{e.difficulty}</span>}{e.archived && <span className="xl-src">Archived</span>}</div>
        <h2 className="h1" style={{ margin: 0 }}>{e.name}</h2>
        <div className="small">{[e.category, e.pattern, e.type, e.equipment].join(" · ")}</div>
        {e.muscles.length > 0 && <div className="small"><b>Muscles:</b> {e.muscles.join(", ")}</div>}
        {e.description && <p className="small" style={{ margin: 0 }}>{e.description}</p>}
        {!!e.steps?.length && <section><div className="eyebrow">How to do it</div><ol className="small">{e.steps.map((s) => <li key={s}>{s}</li>)}</ol></section>}
        {e.cues.length > 0 && <section><div className="eyebrow">Coaching notes</div><ol className="small">{e.cues.map((s) => <li key={s}>{s}</li>)}</ol></section>}
        {e.commonMistake && <section><div className="eyebrow">Mistake to avoid</div><p className="small" style={{ margin: "6px 0 0" }}>{e.commonMistake}</p></section>}
        {!!e.variations?.length && <section><div className="eyebrow">Variations</div><ol className="small">{e.variations.map((s) => <li key={s}>{s}</li>)}</ol></section>}
        {e.teamFrom && <p className="xl-note" style={{ margin: 0 }}>Shared by {e.teamFrom}{lib.gym ? ` at ${lib.gym}` : ""}. Only they can change it. Make your own copy to change it for your clients.</p>}
        {!e.teamFrom && e.shared && <p className="xl-note" style={{ margin: 0 }}>Shared with your gym{lib.gym ? `, ${lib.gym}` : ""}: every trainer there can use it.</p>}
        {(!apex || on) && !e.archived && !e.teamFrom && <FolderSelect exercise={e} say={say} />}
        {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }}>{error}</p>}
        <div className="xl-actions">
          {onUse && !e.archived && <button className="btn act" onClick={() => onUse(e)}><Icons.plus width={14} height={14} /> Add to workout</button>}
          {e.teamFrom ? (
            <button className="btn ghost" onClick={() => onEdit(e)}><Icons.copy width={14} height={14} /> Make my own copy</button>
          ) : apex ? (
            <>
              <button className="btn ghost" aria-pressed={on} onClick={() => void lib.toggleSaved(e.id).catch((x: Error) => setError(x.message))}><Icons.heart width={14} height={14} style={on ? { fill: "currentColor", color: "var(--act)" } : undefined} /> {on ? "Saved" : "Save to My exercises"}</button>
              <button className="btn ghost" onClick={() => onEdit(e)}><Icons.edit width={14} height={14} /> Make my own version</button>
            </>
          ) : (
            <>
              <button className="btn ghost" disabled={busy} onClick={() => onEdit(e)}><Icons.edit width={14} height={14} /> Edit</button>
              <button className="btn ghost" disabled={busy} onClick={run(() => onDuplicate(e))}><Icons.copy width={14} height={14} /> Duplicate</button>
              <button className="btn ghost" disabled={busy} onClick={run(() => onArchive(e, !e.archived))}>{e.archived ? <><Icons.unarchive width={14} height={14} /> Restore</> : <><Icons.archive width={14} height={14} /> Archive</>}</button>
              {confirm
                ? <button className="btn ghost" style={{ color: "var(--crit)" }} disabled={busy} onClick={run(() => onDelete(e))}><Icons.trash width={14} height={14} /> Yes, delete it</button>
                : <button className="btn ghost" disabled={busy} onClick={() => setConfirm(true)}><Icons.trash width={14} height={14} /> Delete</button>}
            </>
          )}
        </div>
        {apex && <p className="xl-note" style={{ margin: 0 }}>APEX movements stay the same for everyone. "Make my own version" saves a private copy you can change.</p>}
      </div>
    </div>
  );
}

/* ───────────── create / edit ───────────── */

type VideoKind = "none" | "upload" | "youtube";

function ExerciseForm({ initial, initialPreview, editingId, first, onSave, onCancel }: {
  initial: ExerciseDraft;
  /** The playable clip of the exercise being edited. */
  initialPreview: DemoVideo | null;
  editingId: number | null;
  /** What the form opens on: a YouTube link, an upload, or the details. */
  first: "youtube" | "upload" | "details";
  onSave: (d: ExerciseDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const lib = useExerciseLibrary();
  const [d, setD] = useState(initial);
  const [text, setText] = useState({ muscles: initial.muscles.join(", "), steps: initial.steps.join("\n"), cues: initial.cues.join("\n"), variations: initial.variations.join("\n") });
  const [kind, setKind] = useState<VideoKind>(initial.upload ? "upload" : initial.youtubeUrl ? "youtube" : first === "youtube" ? "youtube" : first === "upload" ? "upload" : "none");
  const [clip, setClip] = useState<{ src: string; poster: string | null } | null>(initialPreview && initial.upload ? { src: initialPreview.src, poster: initialPreview.poster ?? null } : null);
  /* Clips uploaded in this form but not saved yet: removed again if the trainer cancels or replaces them. */
  const [fresh, setFresh] = useState<UploadedVideo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<YoutubeInfo | null>(null);
  const set = (p: Partial<ExerciseDraft>) => setD((x) => ({ ...x, ...p }));
  const yt = kind === "youtube" ? youtubeId(d.youtubeUrl) : null;

  // Read the video's title and channel, and suggest a name when the trainer hasn't typed one.
  useEffect(() => {
    setInfo(null);
    if (!yt) return;
    let on = true;
    void youtubeInfo(d.youtubeUrl).then((i) => {
      if (!on || !i) return;
      setInfo(i);
      setD((x) => (x.name.trim() ? x : { ...x, name: exerciseNameFromTitle(i.title) }));
    });
    return () => { on = false; };
  }, [yt]); // eslint-disable-line react-hooks/exhaustive-deps

  const discard = (keep?: UploadedVideo | null) => { for (const v of fresh) if (v.path !== keep?.path) void lib.api.discardVideo(v).catch(() => {}); };
  const full = (): ExerciseDraft => ({
    ...d,
    youtubeUrl: kind === "youtube" ? d.youtubeUrl : "",
    upload: kind === "upload" ? d.upload : null,
    muscles: text.muscles.split(",").map((m) => m.trim()).filter(Boolean), steps: lines(text.steps), cues: lines(text.cues), variations: lines(text.variations),
  });
  const save = async () => {
    const draft = full();
    const problem = exerciseDraftProblem(draft);
    if (problem) return setError(problem);
    if (kind === "upload" && !draft.upload) return setError("Upload a clip first, or choose No video.");
    setBusy(true); setError(null);
    try { await onSave(draft); discard(draft.upload); } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  const cancel = () => { discard(initial.upload); onCancel(); };

  const videoChoice = (
    <fieldset className="xl-vid">
      <legend>Video</legend>
      <span className="xl-seg" role="radiogroup" aria-label="Video">
        {([["none", "No video"], ["upload", "Upload a clip"], ["youtube", "YouTube link"]] as const).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{label}</button>
        ))}
      </span>
      {kind === "upload" && (
        <VideoUpload
          value={d.upload}
          preview={clip?.src ?? null}
          onUploaded={(v, src, poster) => { setFresh((f) => [...f, v]); set({ upload: v }); setClip({ src, poster }); }}
          onClear={() => { set({ upload: null }); setClip(null); }}
        />
      )}
      {kind === "youtube" && (
        <label>YouTube link
          <input className="field" inputMode="url" placeholder="https://youtu.be/…" value={d.youtubeUrl} onChange={(e) => set({ youtubeUrl: e.target.value })} autoFocus={first === "youtube"} />
          {d.youtubeUrl.trim() && !youtubeId(d.youtubeUrl) && <span className="tiny" style={{ color: "var(--crit)" }}>That doesn't look like a YouTube link. On YouTube, tap Share, then Copy link.</span>}
        </label>
      )}
    </fieldset>
  );
  const videoFirst = first !== "details";

  return (
    <div className="card xl-form">
      <div className="col">
        <div>
          <div className="eyebrow">{editingId ? "Edit exercise" : first === "youtube" ? "Add from YouTube" : first === "upload" ? "Upload your own video" : "Create exercise"}</div>
          <p className="small" style={{ margin: "4px 0 0" }}>{first === "youtube" ? "Paste a YouTube link. APEX plays it in YouTube's own player and never downloads it. Then add your own name and coaching." : first === "upload" ? "Film it on your phone, then add it here. It stays private to you and your clients." : "Only you and your clients see it. Use it in any workout straight away."}</p>
        </div>
        {videoFirst && videoChoice}
        <label>Name<input className="field" value={d.name} maxLength={80} placeholder="e.g. Banded Hip Airplane" onChange={(e) => set({ name: e.target.value })} autoFocus={first === "details"} /></label>
        <div className="xl-pair">
          <label>Body area<select className="field" value={d.category} onChange={(e) => set({ category: e.target.value as ExerciseDraft["category"] })}>{BODY_AREAS.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Movement pattern<select className="field" value={d.pattern} onChange={(e) => set({ pattern: e.target.value as ExerciseDraft["pattern"] })}>{PATTERNS.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Category<select className="field" value={d.type} onChange={(e) => set({ type: e.target.value as ExerciseDraft["type"] })}>{TRAINING_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Difficulty<select className="field" value={d.difficulty ?? ""} onChange={(e) => set({ difficulty: (e.target.value || null) as ExerciseDraft["difficulty"] })}><option value="">Not set</option>{DIFFICULTIES.map((x) => <option key={x}>{x}</option>)}</select></label>
        </div>
        <label>Equipment
          <input className="field" list="xl-equipment" value={d.equipment} onChange={(e) => set({ equipment: e.target.value })} />
          <datalist id="xl-equipment">{EQUIPMENT.map((x) => <option key={x} value={x} />)}</datalist>
        </label>
        <label>Muscles <span className="tiny">Comma between each, main one first</span><input className="field" placeholder="Glutes, Hamstrings, Core" value={text.muscles} onChange={(e) => setText({ ...text, muscles: e.target.value })} /></label>
        <label>Description<textarea className="field" rows={2} maxLength={600} value={d.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <label>How to do it <span className="tiny">One step per line</span><textarea className="field" rows={4} value={text.steps} onChange={(e) => setText({ ...text, steps: e.target.value })} /></label>
        <label>Coaching notes <span className="tiny">One per line</span><textarea className="field" rows={3} value={text.cues} onChange={(e) => setText({ ...text, cues: e.target.value })} /></label>
        <label>Mistake to avoid<textarea className="field" rows={2} maxLength={600} value={d.commonMistake} onChange={(e) => set({ commonMistake: e.target.value })} /></label>
        <label>Variations <span className="tiny">One per line</span><textarea className="field" rows={2} value={text.variations} onChange={(e) => setText({ ...text, variations: e.target.value })} /></label>
        {!videoFirst && videoChoice}
        {lib.gym && (
          <label className="xl-shared">
            <input type="checkbox" checked={d.shared} onChange={(e) => set({ shared: e.target.checked })} />
            <span><b>Share with my gym</b><br /><span className="tiny">Every trainer at {lib.gym} can add it to their workouts. Only you can change it.</span></span>
          </label>
        )}
        {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }} role="alert">{error}</p>}
        <div className="xl-actions">
          <button className="btn act" disabled={busy} onClick={() => void save()}><Icons.check width={14} height={14} /> {busy ? "Saving…" : editingId ? "Save changes" : "Save to My exercises"}</button>
          <button className="btn ghost" disabled={busy} onClick={cancel}>Cancel</button>
        </div>
      </div>
      <aside className="xl-preview">
        <div className="eyebrow">Your clients will see</div>
        {yt ? (
          <>
            <YoutubePlayer id={yt} title={d.name || "Exercise"} start={youtubeStart(d.youtubeUrl)} />
            {info && <div className="xl-ytcard"><img src={youtubeThumb(yt)} alt="" /><div className="small"><b style={{ color: "var(--text)" }}>{info.title}</b>{info.channel && <div className="tiny">{info.channel}</div>}</div></div>}
          </>
        ) : kind === "upload" && clip ? (
          <video className="xl-yt" style={{ objectFit: "cover" }} src={clip.src} poster={clip.poster ?? undefined} autoPlay muted loop playsInline preload="metadata" />
        ) : <div className="xl-novideo"><Icons.video width={22} height={22} /><span className="small">No video yet</span></div>}
        <div className="h3">{d.name || "New exercise"}</div>
        <div className="small">{[d.category, d.pattern, d.equipment].join(" · ")}</div>
        {kind === "upload" && d.upload && <div className="tiny num">{formatSeconds(d.upload.seconds)} · {formatBytes(d.upload.bytes)}</div>}
        <p className="xl-note" style={{ margin: 0 }}>{kind === "youtube" ? "Only use videos you're allowed to share. YouTube's branding and controls stay on." : kind === "upload" ? "Clips loop silently on your client's screen, like the APEX demos." : "Add a clip you filmed or a YouTube link whenever you like."}</p>
      </aside>
    </div>
  );
}
