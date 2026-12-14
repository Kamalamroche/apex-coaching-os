import { chartDate, chartNumber, nearestIndex, niceTicks, rangeStart, signed, trendStats, usefulRanges, TREND_RANGES, type Better, type TrendRange } from "@apex/core";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import "./trendChart.css";

const H = 176;
const PAD = { top: 22, right: 44, bottom: 24, left: 8 };

/**
 * The progress chart used for weight, measurements, lifts and custom measures.
 * Drag or tap along the line to read any entry; pick a time range; Start, Best, Average and Change underneath.
 * `dates` (ISO, one per value) turn on date labels and the ranges. `better` colours the change and marks the best entry.
 */
export function Spark({ data, unit, dates, better, decimals = 1 }: { data: number[]; unit: string; dates?: string[]; better?: Better; decimals?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [range, setRange] = useState<TrendRange>("all");
  const [active, setActive] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || 320);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.round(e.contentRect.width) || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dated = !!dates && dates.length === data.length;
  const ranges = dated ? usefulRanges(dates) : [];
  const start = dated && ranges.includes(range) ? rangeStart(dates, range) : 0;
  const values = data.slice(start);
  const days = dated ? dates.slice(start) : null;
  const n = values.length;
  useEffect(() => setActive(null), [range, n]);

  const stats = useMemo(() => trendStats(values, better), [values, better]);
  if (!stats || n < 2) return null;

  const ticks = niceTicks(stats.low, stats.high, 3);
  const lo = ticks[0]!;
  const hi = ticks.at(-1)!;
  const plotW = Math.max(60, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i * plotW) / (n - 1);
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  const area = `${line}L${x(n - 1).toFixed(1)} ${PAD.top + plotH}L${x(0).toFixed(1)} ${PAD.top + plotH}Z`;
  const fmt = (v: number) => chartNumber(v, decimals);
  const when = (i: number) => (days ? chartDate(days[i]!) : `Session ${start + i + 1}`);
  const shown = active ?? n - 1;
  const value = values[shown]!;
  const fromStart = Number((value - stats.first).toFixed(decimals));
  const tone = (d: number) => (!better || d === 0 ? "" : (better === "up" ? d > 0 : d < 0) ? " good" : " bad");
  const xLabels = n >= 5 ? [0, Math.round((n - 1) / 2), n - 1] : [0, n - 1];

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
    <div className="tc" ref={ref}>
      <div className="tc-head">
        <div className="grow">
          <div className="tc-val"><b className="num">{fmt(value)}</b> <span>{unit}</span></div>
          <div className="tc-sub">
            <span>{active === null ? (days ? `Latest · ${when(shown)}` : "Latest") : when(shown)}</span>
            {shown > 0 && <span className={`tc-delta${tone(fromStart)}`}>{signed(fromStart)} {unit} {range === "all" ? "since start" : "in range"}</span>}
          </div>
        </div>
        {ranges.length > 0 && (
          <div className="tc-ranges" role="tablist" aria-label="Time range">
            {TREND_RANGES.filter((r) => ranges.includes(r.id)).map((r) => (
              <button key={r.id} role="tab" aria-selected={range === r.id} className={range === r.id ? "on" : ""} onClick={() => setRange(r.id)}>{r.label}</button>
            ))}
          </div>
        )}
      </div>

      <div className="tc-plot">
        <svg width={width} height={H} className="tc-svg" role="img" tabIndex={0}
          aria-label={`${fmt(stats.first)} to ${fmt(stats.last)} ${unit} over ${n} entries. Use the arrow keys to read each entry.`}
          onPointerDown={pick} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && pick(e)}
          onPointerLeave={() => setActive(null)} onPointerUp={(e) => e.pointerType !== "mouse" && setActive(null)} onKeyDown={key} onBlur={() => setActive(null)}>
          <defs>
            <linearGradient id={`tc${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: "var(--data)", stopOpacity: 0.32 }} />
              <stop offset="1" style={{ stopColor: "var(--data)", stopOpacity: 0 }} />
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
            <text x={PAD.left + 2} y={y(stats.avg) - 5}>AVG {fmt(stats.avg)}</text>
          </g>
          <path key={`l${range}`} className="tc-line m-draw" pathLength={1} d={line} />
          {n <= 16 && pts.map(([px, py], i) => <circle key={i} className="tc-dot" cx={px} cy={py} r={2.6} />)}
          {better && stats.bestIndex !== n - 1 && (active === null || Math.abs(active - stats.bestIndex) > 1) && (
            <g className="tc-best">
              <circle cx={pts[stats.bestIndex]![0]} cy={pts[stats.bestIndex]![1]} r={6} />
              <text x={Math.min(Math.max(pts[stats.bestIndex]![0], 18), PAD.left + plotW - 18)} y={pts[stats.bestIndex]![1] - 10}>BEST</text>
            </g>
          )}
          {active !== null && <line className="tc-cross" x1={pts[shown]![0]} x2={pts[shown]![0]} y1={PAD.top - 6} y2={PAD.top + plotH} />}
          <circle className={`tc-knob${active !== null ? " on" : ""}`} cx={pts[shown]![0]} cy={pts[shown]![1]} r={active !== null ? 6 : 5} />
          {xLabels.map((i, k) => (
            <text key={i} className="tc-x" x={x(i)} y={H - 6} textAnchor={k === 0 ? "start" : k === xLabels.length - 1 ? "end" : "middle"}>{when(i)}</text>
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
        <div><dt>Change</dt><dd className={`num${tone(stats.change)}`}>{signed(Number(stats.change.toFixed(decimals)))}</dd></div>
      </dl>
    </div>
  );
}
