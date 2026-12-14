import { allExercises, filterExercises, inFolder, sourceOf, type Exercise, type ExerciseFilter } from "@apex/core";
import { ExerciseThumb, Icons, SourceTag } from "@apex/ui";
import { useMemo, useState } from "react";
import { useExerciseLibrary, useExercisesVersion } from "../exerciseLibraryContext";
import { ExerciseFilters } from "./ExerciseFilters";

const SHOWN = 80;
/** Search term every hybrid-race station carries as an alias, so one chip lists them all. */
const RACE = "race station";

/** Drag payload for a library exercise; the workout list reads it on drop. */
export const EXERCISE_MIME = "application/x-apex-exercise";

/** The movement library as a drag source: APEX movements and the trainer's own. Drag a row into the workout, or tap + to add it at the end. */
export function LibraryPanel({ onAdd, inSheet, onOpenLibrary }: { onAdd: (ex: Exercise) => void; inSheet?: boolean; /** Opens the full exercise library page. */ onOpenLibrary?: () => void }) {
  const lib = useExerciseLibrary();
  const v = useExercisesVersion();
  const [filter, setFilter] = useState<ExerciseFilter>({ area: "All" });
  const [more, setMore] = useState(false);
  /* One of the trainer's folders, or none. */
  const [folder, setFolder] = useState<string | null>(null);
  const list = useMemo(() => allExercises(), [v]);
  const inUse = folder && lib.folders?.some((f) => f.id === folder) ? folder : null;
  const all = useMemo(() => {
    const rows = filterExercises(list, { ...filter, saved: lib.saved });
    return inUse ? inFolder(rows, lib.filed, inUse) : rows;
  }, [list, filter, lib.saved, lib.filed, inUse]);
  const rows = more ? all : all.slice(0, SHOWN);
  const set = (f: ExerciseFilter) => { setFilter(f); setMore(false); };
  const race = filter.query === RACE;

  return (
    <div className={`bld-lib ${inSheet ? "in-sheet" : ""}`}>
      <div className="bld-lib-head">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="eyebrow">Exercise library</div>
          <span className="row" style={{ gap: 10 }}>
            <span className="tiny num">{all.length} / {list.length}</span>
            {onOpenLibrary && <button className="link tiny" onClick={onOpenLibrary}>Open library</button>}
          </span>
        </div>
        <ExerciseFilters filter={race ? { ...filter, area: "All" } : filter} set={set} chipsAfter={
          <>
            <button className={`chip ${race ? "on" : ""}`} onClick={() => set({ ...filter, query: race ? "" : RACE, area: "All" })}>Race stations</button>
            {lib.folders?.map((f) => (
              <button key={f.id} className={`chip ${inUse === f.id ? "on" : ""}`} aria-pressed={inUse === f.id} onClick={() => { setFolder(inUse === f.id ? null : f.id); setMore(false); }}>
                <Icons.folder width={12} height={12} /> {f.name}
              </button>
            ))}
          </>
        } />
      </div>
      <div className="bld-lib-list" role="list">
        {rows.length === 0 && <p className="small" style={{ padding: 14, margin: 0 }}>No exercise matches.{onOpenLibrary && <> <button className="link" onClick={onOpenLibrary}>Create your own</button></>}</p>}
        {rows.map((e) => {
          const saved = lib.saved.has(e.id);
          return (
            <div
              key={e.id}
              role="listitem"
              className="bld-src"
              draggable={!inSheet}
              onDragStart={(ev) => {
                ev.dataTransfer.setData(EXERCISE_MIME, String(e.id));
                ev.dataTransfer.setData("text/plain", e.name);
                ev.dataTransfer.effectAllowed = "copy";
              }}
            >
              {!inSheet && <Icons.grip width={14} height={14} className="bld-grip" aria-hidden />}
              <ExerciseThumb exercise={e} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="h3" style={{ fontSize: 14 }}>{e.name}{sourceOf(e) !== "apex" && <SourceTag exercise={e} />}</div>
                <div className="tiny">{e.pattern} · {e.equipment}</div>
              </div>
              {lib.ready && sourceOf(e) === "apex" && (
                <button className={`bld-heart${saved ? " on" : ""}`} aria-pressed={saved} aria-label={saved ? `Remove ${e.name} from My exercises` : `Save ${e.name} to My exercises`} onClick={() => void lib.toggleSaved(e.id).catch(() => {})}>
                  <Icons.heart width={15} height={15} />
                </button>
              )}
              <button className="bld-add" aria-label={`Add ${e.name}`} onClick={() => onAdd(e)}><Icons.plus width={16} height={16} /></button>
            </div>
          );
        })}
        {!more && all.length > SHOWN && (
          <button className="link" style={{ padding: 14 }} onClick={() => setMore(true)}>Show all {all.length}</button>
        )}
      </div>
    </div>
  );
}
