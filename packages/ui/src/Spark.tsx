import { chartDate, chartNumber, nearestIndex, niceTicks, rangeStart, signed, trendStats, usefulRanges, TREND_RANGES, type Better, type TrendRange } from "@apex/core";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { smoothPath } from "./chartKit";
import "./trendChart.css";

const H = 184;
const PAD = { top: 26, right: 42, bottom: 26, left: 6 };

/** Width of an element, kept up to date. */
export function useBoxWidth<T extends HTMLElement>(fallback = 320): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || fallback);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.round(e.contentRect.width) || fallback));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, width];
}

/** Indices where a new personal best was set (the first entry is the starting point, not a PB). */
export function bestIndices(values: readonly number[], better: Better): number[] {
  const out: number[] = [];
  let best = values[0];
  values.forEach((v, i) => {
    if (i === 0 || best === undefined) return;
    if (better === "up" ? v > best : v < best) { out.push(i); best = v; }
  });
  return out;
}

/**
 * The progress chart used for weight, measurements, lifts and custom measures.
 * Drag or tap along the line to read any entry; pick a time range; Start, Best, Average and Change underneath.
 * `dates` (ISO, one per value) turn on date labels and the ranges. `better` colours the change and marks the best entry.
 * `pbFlags` flags every new personal best (lifts).
 */
export function Spark({ data, unit, dates, better, decimals = 1, pbFlags = false, format }: {
  data: number[]; unit: string; dates?: string[]; better?: Better; decimals?: number; pbFlags?: boolean;
  /** How to print a value (e.g. minutes as 24:17). Defaults to a number with up to `decimals` places. */
  format?: (v: number) => string;
}) {
  const [plotRef, width] = useBoxWidth<HTMLDivElement>();
  const [range, setRange] = useState<TrendRange>("all");
  const [active, setActive] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");

  const dated = !!dates && dates.length === data.length;
  const ranges = dated ? usefulRanges(dates) : [];
  const start = dated && ranges.includes(range) ? rangeStart(dates, range) : 0;
  const values = data.slice(start);
  const days = dated ? dates.slice(start) : null;
  const n = values.length;
  useEffect(() => setActive(null), [range, n]);

  const stats = useMemo(() => trendStats(values, better), [values, better]);
  if (!stats || n < 2) return null;

  const ticks = niceTicks(stats.low, stats.high, 4);
  const lo = ticks[0]!;
  const hi = ticks.at(-1)!;
  const plotW = Math.max(60, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i * plotW) / (n - 1);
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  const line = n > 5 ? smoothPath(pts, 0.16) : pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const area = `${line}L${x(n - 1).toFixed(1)} ${PAD.top + plotH}L${x(0).toFixed(1)} ${PAD.top + plotH}Z`;
  const fmt = format ?? ((v: number) => chartNumber(v, decimals));
  const fmtDelta = (d: number) => (format ? `${d > 0 ? "+" : d < 0 ? "−" : "±"}${format(Math.abs(d))}` : signed(Number(d.toFixed(decimals))));
  const when = (i: number) => (days ? chartDate(days[i]!) : `Session ${start + i + 1}`);
  const shown = active ?? n - 1;
  const value = values[shown]!;
  const fromStart = Number((value - stats.first).toFixed(decimals + 1));
  const isGood = (d: number) => (!better || d === 0 ? null : better === "up" ? d > 0 : d < 0);
  const tone = (d: number) => { const g = isGood(d); return g === null ? "" : g ? " good" : " bad"; };
  const xLabels = days
    ? (n >= 5 ? [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1] : [0, n - 1])
    : n <= 12 ? values.map((_, i) => i) : [0, Math.round((n - 1) / 2), n - 1];
  const flags = pbFlags && better ? bestIndices(values, better).slice(-4) : [];
  const avgText = `AVG ${fmt(stats.avg)}`;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(e.clientX - box.left - PAD.left, plotW, n));
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const now = active ?? n - 1;
    setActive(Math.max(0, Math.min(n - 1, now + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const tipLeft = Math.min(Math.max(pts[shown]![0], 64), width - 64);

  return (
    <div className="tc">
      <div className="tc-head">
        <div className="grow">
          <div className="tc-val"><b className="num">{fmt(value)}</b> <span>{unit}</span></div>
          <div className="tc-sub"><span>{active === null ? `Latest · ${when(shown)}` : when(shown)}</span></div>
          {shown > 0 && fromStart !== 0 && <span className={`tc-badge${tone(fromStart)}`}>{fmtDelta(fromStart)} {unit} {range === "all" ? "since start" : "in range"}</span>}
        </div>
        {ranges.length > 0 && (
          <div className="tc-ranges" role="tablist" aria-label="Time range">
            {TREND_RANGES.filter((r) => ranges.includes(r.id)).map((r) => (
              <button key={r.id} role="tab" aria-selected={range === r.id} className={range === r.id ? "on" : ""} onClick={() => setRange(r.id)}>{r.label}</button>
            ))}
          </div>
        )}
      </div>

      <div className="tc-plot" ref={plotRef}>
        <svg width={width} height={H} className="tc-svg" role="img" tabIndex={0}
          aria-label={`${fmt(stats.first)} to ${fmt(stats.last)} ${unit} over ${n} entries. Use the arrow keys to read each entry.`}
          onPointerDown={pick} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && pick(e)}
          onPointerLeave={() => setActive(null)} onPointerUp={(e) => e.pointerType !== "mouse" && setActive(null)} onKeyDown={key} onBlur={() => setActive(null)}>
          <defs>
            <linearGradient id={`tc${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--data)", stopOpacity: 0.3 }} />
              <stop offset="1" style={{ stopColor: "var(--data)", stopOpacity: 0.02 }} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t} className="tc-grid">
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} />
              <text x={PAD.left + plotW + 8} y={y(t) + 4}>{fmt(t)}</text>
            </g>
          ))}
          <path key={`a${range}`} d={area} fill={`url(#tc${gid})`} className="m-chart" />
          <g className="tc-avg">
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(stats.avg)} y2={y(stats.avg)} />
            <g transform={`translate(${PAD.left + 4} ${y(stats.avg) - 9})`}>
              <rect className="tc-chip" width={avgText.length * 6.3 + 12} height="18" rx="9" />
              <text x="6" y="12.5">{avgText}</text>
            </g>
          </g>
          <path key={`l${range}`} className="tc-line m-draw" pathLength={1} d={line} />
          {n <= 16 && pts.map(([px, py], i) => <circle key={i} className="tc-dot" cx={px} cy={py} r={2.6} />)}
          {flags.map((i) => (
            <g key={`pb${i}`} className="tc-flag" transform={`translate(${Math.min(Math.max(pts[i]![0], 14), PAD.left + plotW - 14)} ${pts[i]![1] - 8})`}>
              <rect x="-13" y="-17" width="26" height="15" rx="4" />
              <path d="M-3.5 -2.5 L0 1.5 L3.5 -2.5 Z" />
              <text y="-6.5">PB</text>
            </g>
          ))}
          {!pbFlags && better && stats.bestIndex !== n - 1 && (active === null || Math.abs(active - stats.bestIndex) > 1) && (
            <g className="tc-best">
              <circle cx={pts[stats.bestIndex]![0]} cy={pts[stats.bestIndex]![1]} r={6} />
              <text x={Math.min(Math.max(pts[stats.bestIndex]![0], 18), PAD.left + plotW - 18)} y={pts[stats.bestIndex]![1] + (better === "down" ? 20 : -11)}>BEST</text>
            </g>
          )}
          {active !== null && <line className="tc-cross" x1={pts[shown]![0]} x2={pts[shown]![0]} y1={PAD.top - 6} y2={PAD.top + plotH} />}
          <circle className={`tc-knob${active !== null ? " on" : ""}`} cx={pts[shown]![0]} cy={pts[shown]![1]} r={active !== null ? 6 : 5} />
          {xLabels.map((i, k) => (
            <text key={i} className="tc-x" x={x(i)} y={H - 7} textAnchor={xLabels.length > 4 ? "middle" : k === 0 ? "start" : k === xLabels.length - 1 ? "end" : "middle"}>{days ? when(i) : start + i + 1}</text>
          ))}
        </svg>
        {active !== null && (
          <div className="tc-tip" style={{ left: tipLeft }} aria-live="polite">
            <b className="num">{fmt(value)} {unit}</b><span>{when(shown)}</span>
          </div>
        )}
      </div>

      <dl className="tc-stats">
        <div><dt>Start</dt><dd className="num">{fmt(stats.first)}</dd></div>
        <div><dt>{better ? "Best" : "High"}</dt><dd className="num">{fmt(better ? values[stats.bestIndex]! : stats.high)}</dd></div>
        <div><dt>Average</dt><dd className="num">{fmt(stats.avg)}</dd></div>
        <div><dt>Change</dt><dd className={`num${tone(stats.change)}`}>{fmtDelta(stats.change)}</dd></div>
      </dl>
    </div>
  );
}

/** The latest entries under a chart, newest first, each with its change from the one before. */
export function EntryList({ title, data, dates, unit, better, decimals = 1, format, limit = 5 }: {
  title: string; data: number[]; dates: string[]; unit: string; better?: Better; decimals?: number; format?: (v: number) => string; limit?: number;
}) {
  const fmt = format ?? ((v: number) => chartNumber(v, decimals));
  const rows = data.map((v, i) => ({ v, d: dates[i]!, prev: i > 0 ? data[i - 1]! : null })).reverse().slice(0, limit);
  if (!rows.length) return null;
  return (
    <div className="tc-list">
      <div className="tc-list-head"><b>{title}</b><span>{data.length} {data.length === 1 ? "entry" : "entries"}</span></div>
      {rows.map((r) => {
        const d = r.prev === null ? null : Number((r.v - r.prev).toFixed(decimals + 1));
        const good = d === null || d === 0 || !better ? null : better === "up" ? d > 0 : d < 0;
        return (
          <div key={r.d} className="tc-row">
            <span className="tc-row-date">{chartDate(r.d)}</span>
            <span className="num tc-row-val">{fmt(r.v)} <small>{unit}</small></span>
            <span className={`num tc-row-d${good === null ? "" : good ? " good" : " bad"}`}>{d === null ? "First" : d === 0 ? "±0" : format ? `${d > 0 ? "+" : "−"}${format(Math.abs(d))}` : signed(d)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** One small chart for a grid of measurements: value, change badge, a mini line with two gridlines and dates. */
export function MiniTrend({ label, data, dates, unit, better, decimals = 1, onOpen }: {
  label: string; data: number[]; dates: string[]; unit: string; better?: Better; decimals?: number; onOpen?: () => void;
}) {
  const [ref, width] = useBoxWidth<HTMLDivElement>(150);
  const gid = useId().replace(/:/g, "");
  const s = trendStats(data, better);
  if (!s) return null;
  const n = data.length;
  const h = 78, r = 28, t = 6, b = 16;
  const ticks = niceTicks(s.low, s.high, 2);
  const lo = ticks[0]!, hi = ticks.at(-1)!;
  const w = Math.max(40, width - r);
  const x = (i: number) => (n > 1 ? (i * w) / (n - 1) : w);
  const y = (v: number) => t + (h - t - b) * (1 - (v - lo) / (hi - lo || 1));
  const pts = data.map((v, i) => [x(i), y(v)] as const);
  const line = n > 5 ? smoothPath(pts, 0.16) : pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const fmt = (v: number) => chartNumber(v, decimals);
  const good = n > 1 && s.change !== 0 && better ? (better === "up" ? s.change > 0 : s.change < 0) : null;
  const body = (
    <>
      <span className="tc-mini-label">{label}</span>
      <span className="tc-mini-val num">{fmt(s.last)} <small>{unit}</small></span>
      {n > 1 && <span className={`tc-badge sm${good === null ? "" : good ? " good" : " bad"}`}>{signed(Number(s.change.toFixed(decimals)))} {unit}</span>}
      <div ref={ref} className="tc-mini-plot">
        {n > 1 ? (
          <svg width={width} height={h} aria-hidden="true">
            <defs>
              <linearGradient id={`mt${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--data)", stopOpacity: 0.28 }} />
                <stop offset="1" style={{ stopColor: "var(--data)", stopOpacity: 0.02 }} />
              </linearGradient>
            </defs>
            {[lo, hi].map((v) => (
              <g key={v} className="tc-grid"><line x1="0" x2={w} y1={y(v)} y2={y(v)} /><text x={w + 4} y={y(v) + 3.5}>{fmt(v)}</text></g>
            ))}
            <path d={`${line}L${x(n - 1)} ${h - b}L0 ${h - b}Z`} fill={`url(#mt${gid})`} />
            <path className="tc-line thin" d={line} />
            <circle className="tc-knob" cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={3.5} />
            <text className="tc-x" x="0" y={h - 3}>{chartDate(dates[0]!)}</text>
            <text className="tc-x" x={w} y={h - 3} textAnchor="end">{chartDate(dates.at(-1)!)}</text>
          </svg>
        ) : <span className="tiny">One entry so far</span>}
      </div>
    </>
  );
  return onOpen
    ? <button type="button" className="tc-mini" onClick={onOpen} aria-label={`${label}: ${fmt(s.last)} ${unit}. Open the full chart`}>{body}</button>
    : <div className="tc-mini">{body}</div>;
}
