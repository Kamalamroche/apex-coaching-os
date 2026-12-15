import { FINDER_FILTERS, FINDER_SORTS, macroStripe, type FinderFilter, type FinderRow, type FinderSort } from "@apex/core";
import { Icons } from "@apex/ui";
import { useState, type ReactNode } from "react";

/** The quick ways in, as a row of tiles above the results: the camera modes, describe and quick add. */
export function FinderTiles({ tiles }: { tiles: { key: string; label: string; icon: ReactNode; on?: boolean; onClick: () => void }[] }) {
  return (
    <div className="ff-tiles" role="group" aria-label="Other ways to log">
      {tiles.map((t) => (
        <button key={t.key} type="button" className={`ff-tile${t.on ? " on" : ""}`} aria-pressed={t.on ?? undefined} onClick={t.onClick}>
          <span className="ff-tile-ic" aria-hidden="true">{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

export type FinderSource = "all" | "recent" | "mine" | "coach";

/** Where to look (all, recent, my foods, the coach's), then quick filters and the sort. */
export function FinderBar({ source, setSource, sources, filters, setFilters, sort, setSort }: {
  source: FinderSource; setSource: (s: FinderSource) => void; sources: [FinderSource, string][];
  filters: FinderFilter[]; setFilters: (f: FinderFilter[]) => void; sort: FinderSort; setSort: (s: FinderSort) => void;
}) {
  const nextSort = FINDER_SORTS[(FINDER_SORTS.findIndex((s) => s.key === sort) + 1) % FINDER_SORTS.length]!;
  return (
    <div className="ff-bar">
      <div className="ff-src" role="tablist" aria-label="Where to look">
        {sources.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={source === k} className={source === k ? "on" : ""} onClick={() => setSource(k)}>{l}</button>)}
      </div>
      <div className="ff-filters" role="group" aria-label="Filters">
        <button type="button" className="ff-sort" onClick={() => setSort(nextSort.key)} aria-label={`Sorted by ${FINDER_SORTS.find((s) => s.key === sort)!.label.toLowerCase()}. Tap for ${nextSort.label.toLowerCase()}.`}>
          <Icons.filters width={14} height={14} />{FINDER_SORTS.find((s) => s.key === sort)!.label}
        </button>
        {FINDER_FILTERS.map((f) => {
          const on = filters.includes(f.key);
          return <button key={f.key} type="button" aria-pressed={on} className={`ff-chip${on ? " on" : ""}`} onClick={() => setFilters(on ? filters.filter((x) => x !== f.key) : [...filters, f.key])}>{on && <Icons.check width={12} height={12} />}{f.label}</button>;
        })}
      </div>
    </div>
  );
}

const SOURCE_TAG: Partial<Record<FinderRow["source"], string>> = { shop: "Shop", mine: "My food" };

/**
 * One food in the results: name and serving, a thin protein / carbs / fat stripe, calories on the right
 * and a round plus that logs one serving at once. Tapping the row opens the amount.
 */
export function FinderRowView({ r, coachName, onOpen, onQuick, showCarbsFat = true }: { r: FinderRow; coachName: string; onOpen?: () => void; onQuick: () => void; showCarbsFat?: boolean }) {
  const [done, setDone] = useState(false);
  const s = macroStripe(r);
  const tag = r.source === "coach" ? `From ${coachName}` : SOURCE_TAG[r.source];
  const quick = () => { onQuick(); setDone(true); setTimeout(() => setDone(false), 1400); };
  return (
    <div className={`ff-row${done ? " done" : ""}`}>
      <button type="button" className="ff-main" onClick={onOpen ?? quick} aria-label={onOpen ? `Choose an amount of ${r.name}` : `Add ${r.name}`}>
        <span className="ff-name">{r.name}</span>
        <span className="ff-meta tiny">
          {tag && <span className={`ff-tag${r.source === "coach" ? " coach" : ""}`}>{tag}</span>}
          {r.grade && <span className={`fgrade-letter sm g-${r.grade}`} aria-label={`Nutri-Score ${r.grade.toUpperCase()}`}>{r.grade.toUpperCase()}</span>}
          {r.serving && <span>{r.serving}</span>}
          <span className="num">P {Math.round(r.proteinG)}{showCarbsFat ? ` · C ${Math.round(r.carbsG)} · F ${Math.round(r.fatG)}` : ""}</span>
        </span>
        {showCarbsFat && <span className="ff-stripe" aria-hidden="true"><i style={{ width: `${s.protein}%`, background: "var(--viz-1)" }} /><i style={{ width: `${s.carbs}%`, background: "var(--act)" }} /><i style={{ width: `${s.fat}%`, background: "var(--viz-3)" }} /></span>}
      </button>
      <span className="ff-kcal num"><b>{Math.round(r.kcal)}</b><small>kcal</small></span>
      <button type="button" className="ff-plus" aria-label={done ? `${r.name} added` : `Add one serving of ${r.name}`} onClick={quick}>
        {done ? <Icons.check width={18} height={18} /> : <Icons.plus width={18} height={18} />}
      </button>
    </div>
  );
}

/** What has gone in this sitting, and the way out. */
export function FinderTray({ line, onDone }: { line: string; onDone: () => void }) {
  if (!line) return null;
  return (
    <div className="ff-tray" role="status">
      <span className="ff-tray-ic" aria-hidden="true"><Icons.check width={15} height={15} /></span>
      <span className="grow small">{line}</span>
      <button type="button" className="btn sm act" onClick={onDone}>Done</button>
    </div>
  );
}
