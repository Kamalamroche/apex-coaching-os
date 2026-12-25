import { useRef, type PointerEvent as RPointerEvent } from "react";
import type { LoadEntry, LoadKind, LoadWeek } from "@apex/core";
import { niceTicks } from "./chartKit";
import { Icons } from "./icons";
import "./weeklyLoad.css";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parse = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(y!, m! - 1, d!); };
/** "7 – 13 Dec", "30 Nov – 6 Dec". */
export function weekLabel(start: string): string {
  const a = parse(start);
  const b = new Date(a); b.setDate(b.getDate() + 6);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}` : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/** The week card: colour by status, big load, the note, daily bars; swipe or tap the arrows to move between weeks. */
export function LoadHero({ week, title, note, current, hasPrev, hasNext, onPrev, onNext, onInfo, at }: {
  /** Where the little pointer under the card sits, in % of its width (over the chosen week on the trend). */
  at?: number;
  week: LoadWeek; title: string; note: string; current: boolean;
  hasPrev: boolean; hasNext: boolean; onPrev: () => void; onNext: () => void; onInfo?: () => void;
}) {
  const start = useRef<number | null>(null);
  const down = (e: RPointerEvent) => { start.current = e.clientX; };
  const up = (e: RPointerEvent) => {
    if (start.current === null) return;
    const dx = e.clientX - start.current;
    start.current = null;
    if (dx > 40 && hasPrev) onPrev();
    if (dx < -40 && hasNext) onNext();
  };
  const top = Math.max(1, ...week.days);
  return (
    <section data-noswipe className={`wl-hero is-${week.status}`} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { start.current = null; }} aria-label="Weekly load">
      <div className="wl-hero-in" key={week.start}>
        <p className="wl-when">{current ? "This week · " : ""}{weekLabel(week.start)}</p>
        <div className="wl-big">
          <b className="num">{week.total.toLocaleString("en-GB")}</b>
          <span>load</span>
          {onInfo && <button type="button" className="wl-info" onClick={onInfo} aria-label="How load is worked out"><Icons.info width={16} height={16} /></button>}
        </div>
        <h2 className="wl-title">{title}</h2>
        <p className="wl-note">{note}</p>
        <div className="wl-days" aria-label="Load per day">
          {week.days.map((v, i) => (
            <div key={i} className="wl-day" title={`${DAYS[i]} ${v}`}>
              <span className="wl-col">{v > 0 ? <i style={{ height: `${Math.max(10, (v / top) * 100)}%` }} /> : <em />}</span>
              <small>{DAYS[i]}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="wl-nav">
        <button type="button" onClick={onPrev} disabled={!hasPrev} aria-label="Previous week"><Icons.back width={20} height={20} /></button>
        <span>Swipe for past weeks</span>
        <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Next week"><Icons.forward width={20} height={20} /></button>
      </div>
      <span className="wl-pointer" style={{ left: `${at ?? 50}%` }} aria-hidden="true" />
    </section>
  );
}

/** Trend under the card: one dot per week joined by a line, the personal range as a soft band, the chosen week marked. */
/** The x of week `i` of `n` on the trend, in % of its width, for the card's pointer. */
export const trendAt = (i: number, n: number) => ((8 + (i * 296) / Math.max(1, n - 1)) / 340) * 100;

export function LoadTrend({ weeks, sel, onSelect, rangeLabel = "Your range" }: { weeks: LoadWeek[]; sel: number; onSelect: (i: number) => void; rangeLabel?: string }) {
  const W = 340, H = 168, L = 8, R = 36, T = 12, B = 24;
  const top = Math.max(100, ...weeks.map((w) => Math.max(w.total, w.range?.high ?? 0)));
  const max = Math.max(top * 1.08, niceTicks(0, top, 3).at(-1)!);
  const ticks = niceTicks(0, max, 3).filter((t) => t <= max);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, weeks.length - 1);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const band = weeks.map((w, i) => (w.range ? { i, w } : null)).filter((p): p is { i: number; w: LoadWeek } => !!p);
  const bandPath = band.length > 1
    ? `M${band.map(({ i, w }) => `${x(i)},${y(w.range!.high)}`).join("L")}L${[...band].reverse().map(({ i, w }) => `${x(i)},${y(w.range!.low)}`).join("L")}Z`
    : "";
  const line = weeks.map((w, i) => `${i ? "L" : "M"}${x(i)},${y(w.total)}`).join("");
  const months: { i: number; m: string }[] = [];
  weeks.forEach((w, i) => { const d = parse(w.start); const m = MONTHS[d.getMonth()]!; if (d.getDate() <= 7 && !months.some((k) => k.m === m)) months.push({ i, m }); });
  const s = weeks[sel];
  return (
    <div className="wl-trend card flat">
      <div className="wl-trend-head">
        <h3 className="h3">{weeks.length}-week trend</h3>
        <span className="wl-key"><i className="wl-key-band" />{rangeLabel}<i className="wl-key-dot" />Load</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="wl-svg" role="img" aria-label={`Weekly load for the last ${weeks.length} weeks`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R + 4} y1={y(t)} y2={y(t)} className="wl-grid" />
            <text x={W - R + 8} y={y(t) + 3.5} className="wl-tick">{t >= 1000 ? `${(t / 1000).toLocaleString("en-GB")}k` : t}</text>
          </g>
        ))}
        {bandPath && <path d={bandPath} className="wl-band" />}
        {s && <line x1={x(sel)} x2={x(sel)} y1={T - 6} y2={H - B} className={`wl-mark is-${s.status}`} />}
        <path d={line} className="wl-line" />
        {weeks.map((w, i) => (
          <g key={w.start} onClick={() => onSelect(i)} className="wl-pt">
            <rect x={x(i) - 9} y={T - 8} width={18} height={H - T - B + 12} fill="transparent" />
            <circle cx={x(i)} cy={y(w.total)} r={i === sel ? 5.5 : 3.2} className={i === sel ? `wl-dot on is-${w.status}` : "wl-dot"} />
          </g>
        ))}
        {months.map(({ i, m }) => <text key={m} x={x(i)} y={H - 6} className="wl-month">{m}</text>)}
      </svg>
    </div>
  );
}

const KIND_ICON: Record<LoadKind, keyof typeof Icons> = { strength: "train", run: "run", swim: "swim", ride: "ride", row: "row", walk: "walk", hike: "hike", other: "pulse" };
const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

/** The week's sessions with their load, newest first. */
export function LoadSessions({ items, status }: { items: LoadEntry[]; status: LoadWeek["status"] }) {
  return (
    <div className="card flat list wl-list">
      {items.length === 0 && <div className="li small">No sessions this week.</div>}
      {items.map((it) => {
        const Ico = Icons[KIND_ICON[it.kind]];
        return (
          <div className="li" key={it.id}>
            <span className="wl-ico"><Ico width={18} height={18} /></span>
            <div className="grow">
              <div className="small">{when(it.at)}</div>
              <div className="h3">{it.name}</div>
              <div className="small">{it.minutes} min · {it.rpe ? `RPE ${it.rpe}` : "effort not logged"}</div>
            </div>
            <b className={`num wl-load is-${status}`}>{it.load}</b>
          </div>
        );
      })}
    </div>
  );
}
