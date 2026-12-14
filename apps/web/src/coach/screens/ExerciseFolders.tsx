import { FOLDER_IDEAS, FOLDER_NAME_MAX, exerciseCount, folderNameProblem, type Exercise, type FolderPick } from "@apex/core";
import { Icons } from "@apex/ui";
import { useState } from "react";
import { useExerciseLibrary } from "../exerciseLibraryContext";

/* Folders and picking several exercises at once, for My exercises in the exercise library. */

/** A name box for a new or renamed folder. */
function FolderName({ initial = "", exceptId, onDone, onCancel, label }: {
  initial?: string;
  exceptId?: string;
  label: string;
  onDone: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const lib = useExerciseLibrary();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (n = name) => {
    const problem = folderNameProblem(n, lib.folders ?? [], exceptId);
    if (problem) return setError(problem);
    setBusy(true);
    try { await onDone(n.trim()); } catch (x) { setError((x as Error).message); setBusy(false); }
  };
  const ideas = !exceptId && !(lib.folders ?? []).length ? FOLDER_IDEAS : [];
  return (
    <form className="xl-fname" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <input className="field" autoFocus value={name} maxLength={FOLDER_NAME_MAX} placeholder="Folder name, e.g. Warm-ups" aria-label={label}
          onChange={(e) => { setName(e.target.value); setError(null); }} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }} />
        <button className="btn act" type="submit" disabled={busy}>{exceptId ? "Rename" : "Make folder"}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
      {ideas.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <span className="tiny">Ideas:</span>
          {ideas.map((i) => <button key={i} type="button" className="chip" onClick={() => void go(i)}>{i}</button>)}
        </div>
      )}
      {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }}>{error}</p>}
    </form>
  );
}

/** Folder chips above My exercises: All, each folder with its count, Not in a folder, and New folder. */
export function FolderBar({ pick, setPick, counts, total, unfiled, say }: {
  pick: FolderPick;
  setPick: (p: FolderPick) => void;
  counts: Map<string, number>;
  total: number;
  unfiled: number;
  say: (m: string) => void;
}) {
  const lib = useExerciseLibrary();
  const [mode, setMode] = useState<"idle" | "new" | "rename" | "delete">("idle");
  const [error, setError] = useState<string | null>(null);
  const folders = lib.folders ?? [];
  const current = folders.find((f) => f.id === pick);
  return (
    <div className="xl-folders">
      <div className="xl-fchips" role="tablist" aria-label="Folders">
        <button role="tab" aria-selected={pick === "all"} className={`xl-fchip${pick === "all" ? " on" : ""}`} onClick={() => { setPick("all"); setMode("idle"); }}>
          All <span className="num">{total}</span>
        </button>
        {folders.map((f) => (
          <button key={f.id} role="tab" aria-selected={pick === f.id} className={`xl-fchip${pick === f.id ? " on" : ""}`} onClick={() => { setPick(f.id); setMode("idle"); }}>
            <Icons.folder width={14} height={14} />{f.name} <span className="num">{counts.get(f.id) ?? 0}</span>
          </button>
        ))}
        {folders.length > 0 && unfiled > 0 && (
          <button role="tab" aria-selected={pick === "none"} className={`xl-fchip ghost${pick === "none" ? " on" : ""}`} onClick={() => { setPick("none"); setMode("idle"); }}>
            Not in a folder <span className="num">{unfiled}</span>
          </button>
        )}
        <button className="xl-fchip add" onClick={() => setMode("new")}><Icons.folderPlus width={14} height={14} /> New folder</button>
      </div>
      {mode === "new" && (
        <FolderName label="New folder name" onCancel={() => setMode("idle")}
          onDone={async (n) => { const f = await lib.createFolder(n); setMode("idle"); setPick(f.id); say(`Folder ${f.name} made. Pick exercises with Select to move them in.`); }} />
      )}
      {current && mode === "idle" && (
        <div className="row xl-fmanage">
          <span className="tiny">Folder: <b>{current.name}</b></span>
          <button className="link small" onClick={() => setMode("rename")}>Rename</button>
          <button className="link small" onClick={() => setMode("delete")}>Delete folder</button>
        </div>
      )}
      {current && mode === "rename" && (
        <FolderName label="Folder name" initial={current.name} exceptId={current.id} onCancel={() => setMode("idle")}
          onDone={async (n) => { await lib.renameFolder(current.id, n); setMode("idle"); say(`Renamed to ${n}`); }} />
      )}
      {current && mode === "delete" && (
        <div className="xl-fconfirm">
          <span className="small">Delete <b>{current.name}</b>? Its {exerciseCount(counts.get(current.id) ?? 0)} stay in your library, just not in a folder.</span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost" style={{ color: "var(--crit)" }} onClick={async () => {
              setError(null);
              try { await lib.deleteFolder(current.id); setPick("all"); setMode("idle"); say(`Folder ${current.name} deleted. Its exercises are still in your library.`); } catch (x) { setError((x as Error).message); }
            }}><Icons.trash width={14} height={14} /> Yes, delete the folder</button>
            <button className="btn ghost" onClick={() => setMode("idle")}>Keep it</button>
          </div>
          {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }}>{error}</p>}
        </div>
      )}
    </div>
  );
}

/** Pick a folder for one exercise, on its own page. */
export function FolderSelect({ exercise, say }: { exercise: Exercise; say: (m: string) => void }) {
  const lib = useExerciseLibrary();
  const [error, setError] = useState<string | null>(null);
  if (!lib.folders) return null;
  const value = lib.filed.get(exercise.id) ?? "";
  return (
    <label className="xl-fsel">
      <span className="eyebrow">Folder</span>
      <select className="field" value={value} onChange={async (e) => {
        const id = e.target.value || null;
        setError(null);
        try {
          await lib.file([exercise.id], id);
          const name = lib.folders?.find((f) => f.id === id)?.name;
          say(name ? `${exercise.name} is in ${name}` : `${exercise.name} is out of its folder`);
        } catch (x) { setError((x as Error).message); }
      }}>
        <option value="">Not in a folder</option>
        {lib.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      {!lib.folders.length && <span className="tiny">Make folders on My exercises.</span>}
      {error && <span className="small" style={{ color: "var(--crit)" }}>{error}</span>}
    </label>
  );
}

/** The bar shown while picking several exercises: move them, add them to the workout, archive, remove or delete. */
export function BulkBar({ picked, archivedView, onUseMany, onClear, onDone, say }: {
  picked: Exercise[];
  archivedView: boolean;
  onUseMany?: (list: Exercise[]) => void;
  onClear: () => void;
  onDone: () => void;
  say: (m: string) => void;
}) {
  const lib = useExerciseLibrary();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const own = picked.filter((e) => e.id >= 100000);
  const apex = picked.filter((e) => e.id < 100000);
  const n = picked.length;
  const run = (fn: () => Promise<string>) => async () => {
    setBusy(true); setError(null);
    try { say(await fn()); onClear(); setConfirm(false); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const move = async (value: string) => {
    if (value === "__new") return setNaming(true);
    const id = value === "__out" ? null : value;
    const name = lib.folders?.find((f) => f.id === id)?.name;
    await run(async () => { await lib.file(picked.map((e) => e.id), id); return name ? `${exerciseCount(n)} moved to ${name}` : `${exerciseCount(n)} taken out of their folder`; })();
  };
  return (
    <div className="xl-bulk" role="region" aria-label="Selected exercises">
      <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <b className="xl-bulk-n">{n ? `${exerciseCount(n)} selected` : "Tap exercises to select them"}</b>
        {n > 0 && (
          <>
            {lib.folders && !archivedView && (
              <label className="xl-bulk-move">
                <Icons.moveTo width={14} height={14} />
                <select className="field" value="" disabled={busy} aria-label="Move to folder" onChange={(e) => void move(e.target.value)}>
                  <option value="" disabled>Move to folder…</option>
                  {lib.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  <option value="__out">Not in a folder</option>
                  <option value="__new">New folder…</option>
                </select>
              </label>
            )}
            {onUseMany && !archivedView && <button className="btn act" disabled={busy} onClick={() => onUseMany(picked)}><Icons.plus width={14} height={14} /> Add to workout</button>}
            {own.length > 0 && (archivedView
              ? <button className="btn ghost" disabled={busy} onClick={run(async () => { for (const e of own) await lib.api.setArchived(e.id, false); return `${exerciseCount(own.length)} back in your library`; })}><Icons.unarchive width={14} height={14} /> Restore</button>
              : <button className="btn ghost" disabled={busy} onClick={run(async () => { for (const e of own) await lib.api.setArchived(e.id, true); return `${exerciseCount(own.length)} archived. Old workouts still show them.`; })}><Icons.archive width={14} height={14} /> Archive</button>)}
            {apex.length > 0 && <button className="btn ghost" disabled={busy} onClick={run(async () => { await lib.setSavedMany(apex.map((e) => e.id), false); return `${exerciseCount(apex.length)} taken out of My exercises`; })}><Icons.heart width={14} height={14} /> Unsave APEX</button>}
            {own.length > 0 && (confirm
              ? <button className="btn ghost" style={{ color: "var(--crit)" }} disabled={busy} onClick={run(async () => {
                  let kept = 0;
                  for (const e of own) if ((await lib.api.remove(e.id)) === "archived") kept++;
                  return kept ? `${exerciseCount(own.length - kept)} deleted, ${kept} archived because a workout uses them` : `${exerciseCount(own.length)} deleted`;
                })}><Icons.trash width={14} height={14} /> Yes, delete {exerciseCount(own.length)}</button>
              : <button className="btn ghost" disabled={busy} onClick={() => setConfirm(true)}><Icons.trash width={14} height={14} /> Delete</button>)}
          </>
        )}
        <button className="btn ghost xl-bulk-done" onClick={onDone}>Done</button>
      </div>
      {naming && n > 0 && (
        <FolderName label="New folder name" onCancel={() => setNaming(false)}
          onDone={async (name) => { await run(async () => { const f = await lib.createFolder(name); await lib.file(picked.map((e) => e.id), f.id); return `${exerciseCount(n)} moved to ${f.name}`; })(); setNaming(false); }} />
      )}
      {n > 0 && apex.length > 0 && own.length > 0 && <p className="xl-note" style={{ margin: 0 }}>Archive and Delete apply to your own exercises only. APEX movements can be unsaved.</p>}
      {error && <p className="small" style={{ color: "var(--crit)", margin: 0 }}>{error}</p>}
    </div>
  );
}
