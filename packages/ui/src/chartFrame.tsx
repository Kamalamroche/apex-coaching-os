import type { ReactNode } from "react";
import "./trendChart.css";

/* The parts every chart shares, so all of them read the same way:
   a big reading on top (it follows your finger), a small pill on the chart, and a stats strip underneath. */

/** Big number + unit, with a line under it (date, change…) and optional controls on the right. */
export function ChartReading({ value, unit, sub, right }: { value: ReactNode; unit?: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="tc-head">
      <div className="grow">
        <div className="tc-val"><b className="num">{value}</b>{unit && <> <span>{unit}</span></>}</div>
        {sub && <div className="tc-sub">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

/** "+2.5 kg since start", green when it goes the right way and amber when it doesn't. */
export function ChartDelta({ good, children }: { good: boolean | null; children: ReactNode }) {
  return <span className={`tc-badge${good === null ? "" : good ? " good" : " bad"}`}>{children}</span>;
}

/** The strip under a chart: up to four labelled numbers. */
export function ChartStats({ items }: { items: { label: string; value: ReactNode; good?: boolean | null }[] }) {
  return (
    <dl className="tc-stats" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((s) => (
        <div key={s.label}><dt>{s.label}</dt><dd className={`num${s.good === true ? " good" : s.good === false ? " bad" : ""}`}>{s.value}</dd></div>
      ))}
    </dl>
  );
}

/** The dark pill over the point being read. `left` in pixels or a percentage string. */
export function ChartPill({ left, value, sub }: { left: number | string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="tc-tip" style={{ left }} aria-live="polite">
      <b className="num">{value}</b>{sub && <span>{sub}</span>}
    </div>
  );
}
