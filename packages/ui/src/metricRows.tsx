import type { MetricStatus } from "@apex/core";
import type { CSSProperties, ReactNode } from "react";
import { Icons, type IconName } from "./icons";
import "./metricRows.css";

/** The small chart on the right of a metric row. */
export type MetricChart =
  | { kind: "week"; marks: boolean[]; labels?: string[] }
  | { kind: "bars"; values: number[] }
  | { kind: "line"; values: number[] }
  | { kind: "ring"; pct: number };

export interface MetricRowProps {
  icon: IconName;
  /** A colour token, such as var(--viz-1). */
  tint: string;
  value: ReactNode;
  unit?: string;
  label: string;
  chart?: MetricChart;
  status?: MetricStatus;
  /** Tapping the row opens more (a trend or the page behind it). Without it the row has no chevron. */
  onOpen?: () => void;
}

/**
 * One metric as a full-width row: a solid icon tile, the number with its label, a small chart and a status word.
 * Kamal chose this "status rows" design on 29 Dec 2026 for every metric in the app.
 */
export function MetricRow({ icon, tint, value, unit, label, chart, status, onOpen }: MetricRowProps) {
  const I = Icons[icon];
  const body = (
    <>
      <span className="mr-ico" aria-hidden><I /></span>
      <span className="mr-num">
        <b className="num">{value}{unit && <small>{unit}</small>}</b>
        <span className="mr-label">{label}</span>
      </span>
      {chart && <MiniChart chart={chart} />}
      {status && <span className={`mr-pill ${status.tone}`}>{status.label}</span>}
      {onOpen && <Icons.forward className="mr-go" width={16} height={16} aria-hidden />}
    </>
  );
  const style = { "--tint": tint } as CSSProperties;
  return onOpen
    ? <button type="button" className="mr-row" style={style} onClick={onOpen}>{body}</button>
    : <div className="mr-row" style={style}>{body}</div>;
}

/** A stack of metric rows, optionally with a heading. */
export function MetricRows({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="mr-list">
      {title && <div className="mr-head"><h3 className="h3">{title}</h3>{aside}</div>}
      {children}
    </div>
  );
}

function MiniChart({ chart }: { chart: MetricChart }) {
  if (chart.kind === "ring") {
    const p = Math.max(0, Math.min(100, chart.pct));
    return (
      <span className="mr-chart mr-ring" role="img" aria-label={`${Math.round(p)}%`}>
        <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" className="trk" /><circle cx="18" cy="18" r="15" className="fill" pathLength={100} strokeDasharray={`${p} 100`} /></svg>
      </span>
    );
  }
  if (chart.kind === "line") {
    const v = chart.values.length > 1 ? chart.values : [0, 0];
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
    const pts = v.map((y, i) => `${(i / (v.length - 1)) * 60},${22 - ((y - lo) / span) * 18}`);
    return (
      <span className="mr-chart mr-line" aria-hidden>
        <svg viewBox="0 0 60 26" preserveAspectRatio="none"><polygon points={`0,26 ${pts.join(" ")} 60,26`} className="area" /><polyline points={pts.join(" ")} className="ln" /></svg>
      </span>
    );
  }
  if (chart.kind === "bars") {
    const hi = Math.max(1, ...chart.values);
    return <span className="mr-chart mr-bars" aria-hidden>{chart.values.map((n, i) => <i key={i} style={{ height: `${Math.max(14, (n / hi) * 100)}%` }} className={n > 0 ? "on" : ""} />)}</span>;
  }
  const hit = chart.marks.filter(Boolean).length;
  return (
    <span className="mr-chart mr-bars week" role="img" aria-label={`${hit} of ${chart.marks.length} days`}>
      {chart.marks.map((on, i) => <i key={i} className={on ? "on" : ""} style={{ height: on ? "100%" : "30%" }} title={chart.labels?.[i]} />)}
    </span>
  );
}
