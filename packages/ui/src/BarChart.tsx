import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { niceTicks } from "./chartKit";
import { useBoxWidth } from "./Spark";
import "./trendChart.css";

export type BarSegment = { value: number; colour: string };
export type Bar = { key: string; label: string; segments: BarSegment[] };

const PAD = { top: 30, right: 40, bottom: 24, left: 4 };

/**
 * The bar chart every bar view shares (weekly distance, sleep, income): a framed panel with a value axis,
 * gridlines, a dashed average or target line with its chip, stacked segments, and a callout over the bar being read.
 * Tap or drag across the bars to read one; arrow keys step through them.
 */
export function BarChart({ bars, selected, onSelect, format, avg, target, ticks: fixedTicks, callout, height = 176, label, grouped = false }: {
  bars: Bar[];
  selected: number;
  onSelect: (i: number) => void;
  /** How to print a value on the axis, the chips and the callout. */
  format: (v: number) => string;
  /** A dashed average line with an "AVG …" chip. */
  avg?: number | null;
  /** A dashed target line with its own chip (e.g. "8 h"). */
  target?: { value: number; text: string } | null;
  /** Gridline values, when the units call for round steps of their own (hours of sleep). */
  ticks?: number[];
  /** The callout over the selected bar. Defaults to its total. */
  callout?: string;
  height?: number;
  label: string;
  /** Segments side by side (e.g. joined vs left) instead of stacked. */
  grouped?: boolean;
}) {
  const [ref, width] = useBoxWidth<HTMLDivElement>();
  const gid = useId().replace(/:/g, "");
  const n = bars.length;
  if (!n) return null;
  const totals = bars.map((b) => (grouped ? Math.max(0, ...b.segments.map((s) => s.value)) : b.segments.reduce((a, s) => a + Math.max(0, s.value), 0)));
  const top = Math.max(1, ...totals, target?.value ?? 0, avg ?? 0);
  const ticks = fixedTicks?.length ? fixedTicks : niceTicks(0, top, 4);
  const hi = Math.max(ticks.at(-1)!, top);
  const plotW = Math.max(60, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const slot = plotW / n;
  const bw = Math.min(28, Math.max(6, slot * 0.58));
  const cx = (i: number) => PAD.left + slot * (i + 0.5);
  const y = (v: number) => PAD.top + plotH - (v / hi) * plotH;
  const base = PAD.top + plotH;
  const labelW = Math.max(...bars.map((b) => b.label.length)) * 6.4 + 10;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / labelW))));
  const showX = (i: number) => i === n - 1 || (i % every === 0 && n - 1 - i >= every / 2);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onSelect(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - box.left - PAD.left) / slot))));
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    onSelect(Math.max(0, Math.min(n - 1, selected + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const chip = (text: string, yy: number, cls: string) => (
    <g className={`tc-avg ${cls}`}>
      <line x1={PAD.left} x2={PAD.left + plotW} y1={yy} y2={yy} />
      <g transform={`translate(${PAD.left + 4} ${yy - 9})`}>
        <rect className="tc-chip" width={text.length * 6.3 + 12} height="18" rx="9" />
        <text x="6" y="12.5">{text}</text>
      </g>
    </g>
  );
  const selTop = y(totals[selected] ?? 0);
  const calloutText = callout ?? format(totals[selected] ?? 0);
  const pillLeft = Math.min(Math.max(cx(selected), 52), width - 52);

  return (
    <div className="tc-plot tc-bars" ref={ref}>
      <svg width={width} height={height} className="tc-svg" role="img" tabIndex={0} aria-label={`${label}. Use the arrow keys to read each bar.`}
        onPointerDown={pick} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && pick(e)} onKeyDown={key}>
        <defs>
          <clipPath id={`bc${gid}`}><rect x={PAD.left} y={0} width={plotW} height={base} /></clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t} className="tc-grid">
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} />
            <text x={PAD.left + plotW + 6} y={y(t) + 3.5}>{format(t)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const on = i === selected;
          const x0 = cx(i) - bw / 2;
          if (grouped) {
            const m = b.segments.length || 1;
            const sw = (bw - 2 * (m - 1)) / m;
            return (
              <g key={b.key} className={`tc-bar${on ? " on" : ""}`}>
                <g>
                  {b.segments.map((s, k) => {
                    const h = (Math.max(0, s.value) / hi) * plotH;
                    return h > 0
                      ? <rect key={k} x={x0 + k * (sw + 2)} y={base - h} width={sw} height={h} rx={Math.min(3, sw / 3)} style={{ fill: s.colour }} />
                      : <rect key={k} x={x0 + k * (sw + 2)} y={base - 2} width={sw} height={2} rx={1} className="tc-bar-empty" />;
                  })}
                </g>
                {on && <rect className="tc-bar-ring" x={x0 - 3} y={y(totals[i]!) - 3} width={bw + 6} height={Math.max(4, base - y(totals[i]!)) + 3} rx={4} />}
              </g>
            );
          }
          let acc = 0;
          const h = Math.max(0, base - y(totals[i]!));
          return (
            <g key={b.key} className={`tc-bar${on ? " on" : ""}`}>
              <clipPath id={`bb${gid}${i}`}><rect x={x0} y={base - h} width={bw} height={h + 6} rx={Math.min(5, bw / 3)} /></clipPath>
              <g clipPath={`url(#bb${gid}${i})`}>
                {b.segments.map((s, k) => {
                  const sh = (Math.max(0, s.value) / hi) * plotH;
                  acc += sh;
                  return <rect key={k} x={x0} y={base - acc} width={bw} height={Math.max(0, sh - (k < b.segments.length - 1 && sh > 3 ? 1.5 : 0))} style={{ fill: s.colour }} />;
                })}
              </g>
              {on && h > 0 && <rect className="tc-bar-ring" x={x0 - 2.5} y={base - h - 2.5} width={bw + 5} height={h + 2.5} rx={Math.min(6, bw / 3 + 2)} />}
              {totals[i] === 0 && <rect x={x0} y={base - 2} width={bw} height={2} rx={1} className="tc-bar-empty" />}
            </g>
          );
        })}
        <line className="tc-base" x1={PAD.left} x2={PAD.left + plotW} y1={base} y2={base} />
        {target && chip(target.text, y(target.value), "target")}
        {avg !== null && avg !== undefined && avg > 0 && chip(`AVG ${format(avg)}`, y(avg), "")}
        {bars.map((b, i) => showX(i) && (
          <text key={b.key} className={`tc-x${i === selected ? " on" : ""}`} x={cx(i)} y={height - 7} textAnchor="middle">{b.label}</text>
        ))}
      </svg>
      <div className="tc-tip tc-callout" style={{ left: pillLeft, top: Math.max(-4, selTop - 30) }} aria-live="polite"><b className="num">{calloutText}</b></div>
    </div>
  );
}
