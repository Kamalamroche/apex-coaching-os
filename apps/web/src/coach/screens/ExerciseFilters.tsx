import { BODY_AREAS, EQUIPMENT, PATTERNS, TRAINING_TYPES, activeFilterCount, type ExerciseFilter, type SourceFilter } from "@apex/core";
import { Icons } from "@apex/ui";
import { useState, type ReactNode } from "react";
import { useExerciseLibrary } from "../exerciseLibraryContext";

const SOURCES: SourceFilter[] = ["All", "APEX", "Mine", "Gym"];

/** Search + body-area chips, and a Filters panel: equipment, pattern, type, source, has video, saved. All combine. */
export function ExerciseFilters({ filter, set, placeholder, showSource = true, areaChips = true, chipsAfter }: {
  filter: ExerciseFilter;
  set: (f: ExerciseFilter) => void;
  placeholder?: string;
  showSource?: boolean;
  areaChips?: boolean;
  /** Extra chips after the body areas, e.g. "Race stations". */
  chipsAfter?: ReactNode;
}) {
  const lib = useExerciseLibrary();
  const [open, setOpen] = useState(false);
  const extra = activeFilterCount({ ...filter, area: "All" });
  const patch = (p: Partial<ExerciseFilter>) => set({ ...filter, ...p });
  return (
    <div className="xl-filters">
      <div className="xl-search">
        <input className="field" placeholder={placeholder ?? 'Search: "db rdl", "glutes", "cable"'} value={filter.query ?? ""} onChange={(e) => patch({ query: e.target.value })} autoComplete="off" aria-label="Search exercises" />
        <button className={`btn ghost sm xl-fbtn${open ? " on" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <Icons.filters width={14} height={14} /> Filters{extra > 0 && <span className="num">{extra}</span>}
        </button>
      </div>
      {areaChips && (
        <div className="chips">
          {(["All", ...BODY_AREAS] as const).map((a) => <button key={a} className={`chip ${(filter.area ?? "All") === a ? "on" : ""}`} onClick={() => patch({ area: a })}>{a}</button>)}
          {chipsAfter}
        </div>
      )}
      {open && (
        <div className="xl-panel" role="group" aria-label="Exercise filters">
          <label>Equipment
            <select className="field" value={filter.equipment ?? "All"} onChange={(e) => patch({ equipment: e.target.value })}>
              <option value="All">Any equipment</option>
              {EQUIPMENT.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Movement pattern
            <select className="field" value={filter.pattern ?? "All"} onChange={(e) => patch({ pattern: e.target.value as ExerciseFilter["pattern"] })}>
              <option value="All">Any pattern</option>
              {PATTERNS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Training type
            <select className="field" value={filter.type ?? "All"} onChange={(e) => patch({ type: e.target.value as ExerciseFilter["type"] })}>
              <option value="All">Any type</option>
              {TRAINING_TYPES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <div className="xl-toggles">
            {showSource && (
              <span className="xl-seg" role="radiogroup" aria-label="Source">
                {SOURCES.filter((s) => s !== "Gym" || !!lib.gym).map((s) => <button key={s} role="radio" aria-checked={(filter.source ?? "All") === s} className={(filter.source ?? "All") === s ? "on" : ""} onClick={() => patch({ source: s })}>{s === "Mine" ? "My exercises" : s}</button>)}
              </span>
            )}
            <button className={`chip ${filter.withVideo ? "on" : ""}`} aria-pressed={!!filter.withVideo} onClick={() => patch({ withVideo: !filter.withVideo })}><Icons.play width={11} height={11} /> Has video</button>
            <button className={`chip ${filter.savedOnly ? "on" : ""}`} aria-pressed={!!filter.savedOnly} onClick={() => patch({ savedOnly: !filter.savedOnly })}><Icons.heart width={11} height={11} /> Saved</button>
            {extra > 0 && <button className="link" onClick={() => set({ query: filter.query, area: filter.area })}>Clear filters</button>}
          </div>
        </div>
      )}
    </div>
  );
}
