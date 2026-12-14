import {
  BALANCE_LABEL, clockLabel, formatSleep, hypnoRuns, type BalanceZone, type TrainingBalance, type Baseline, type Contributor, type HypnoStage, type LoadDay, type RecoveryDay, type SleepSchedule, type SleepStages,
} from "@apex/core";
import { niceTicks, smoothPath } from "./chartKit";
import { useId, useState, type CSSProperties, type PointerEvent } from "react";
import { ChartDelta, ChartPill, ChartReading, ChartStats } from "./chartFrame";
import { BarChart } from "./BarChart";

/* Recovery visuals, plain SVG and tokens only. Calm by design: hairlines, flat fills, the four
   --viz hues for identity and good/warn/crit only for state. Every chart can be scrubbed to read a day. */

/** Fixed order and hue per stage: deep, light, REM, awake take --viz-1..4 so they always read apart. */
export const STAGE_COLOURS: Record<keyof SleepStages, string> = { deep: "var(--viz-1)", light: "var(--viz-3)", rem: "var(--viz-4)", awake: "var(--viz-2)" };
export const STAGE_LABEL: Record<keyof SleepStages, string> = { deep: "Deep", rem: "REM", light: "Light", awake: "Awake" };
const STAGE_ORDER: (keyof SleepStages)[] = ["deep", "light", "rem", "awake"];
/** Lanes from top to bottom: awake highest, deep lowest, the way a night is usually drawn. */
const LANE: Record<HypnoStage, number> = { awake: 0, rem: 1, light: 2, deep: 3 };

const dayLabel = (date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", opts);
const scrubIndex = (e: PointerEvent<Element>, n: number) => {
  const r = e.currentTarget.getBoundingClientRect();
  return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (n - 1));
};

function StageKey({ stages }: { stages: SleepStages }) {
  const total = STAGE_ORDER.reduce((a, k) => a + stages[k], 0) || 1;
  return (
    <div className="rc-stage-key">
      {STAGE_ORDER.map((k) => (
        <div key={k}>
          <span><i style={{ background: STAGE_COLOURS[k] }} />{STAGE_LABEL[k]}</span>
          <b className="num">{formatSleep(stages[k]).replace(/^0 h /, "")}</b>
          <small className="num">{Math.round((stages[k] / total) * 100)}%</small>
        </div>
      ))}
    </div>
  );
}

/** Time in each stage as one strip, for providers that send totals but no timeline. */
export function SleepStagesBar({ stages }: { stages: SleepStages }) {
  return (
    <div className="rc-stages">
      <div className="rc-stage-strip" role="img" aria-label={STAGE_ORDER.map((k) => `${STAGE_LABEL[k]} ${formatSleep(stages[k])}`).join(", ")}>
        {STAGE_ORDER.map((k) => stages[k] > 0 && <i key={k} style={{ flexGrow: stages[k], background: STAGE_COLOURS[k] }} />)}
      </div>
      <StageKey stages={stages} />
    </div>
  );
}

/**
 * The night as it happened: four lanes (awake, REM, light, deep), each block where the client was in
 * that stage, with thin risers between them and the clock along the bottom. Drag to read a moment.
 */
export function Hypnogram({ day }: { day: RecoveryDay & { hypnogram: string; bedtime: string } }) {
  const [at, setAt] = useState<number | null>(null);
  const runs = hypnoRuns(day.hypnogram);
  const total = day.hypnogram.length * 5;
  if (!runs.length || !total) return null;
  const W = 340, label = 44, laneH = 22, gap = 6, top = 4, axis = 20;
  const H = top + 4 * laneH + 3 * gap + axis;
  const plotW = W - label - 4;
  const x = (m: number) => label + (m / total) * plotW;
  const y = (s: HypnoStage) => top + LANE[s] * (laneH + gap);
  const start = new Date(day.bedtime);
  const clock = (m: number) => new Date(start.getTime() + m * 60_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  // Hour ticks on the hour.
  const first = 60 - start.getMinutes();
  const every = total > 6 * 60 ? 2 : 1;
  const ticks = [...Array(Math.ceil(total / 60))].map((_, i) => first + i * 60).filter((m) => m > 20 && m < total - 20).filter((_, i) => i % every === 0);
  const shown = at === null ? null : runs.find((r) => at >= r.start && at < r.start + r.minutes) ?? null;
  const stages = day.stages ?? runs.reduce<SleepStages>((s, r) => ({ ...s, [r.stage]: s[r.stage] + r.minutes }), { deep: 0, rem: 0, light: 0, awake: 0 });
  const asleep = total - stages.awake;
  const efficiency = Math.round((asleep / total) * 100);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    setAt(Math.round(Math.min(1, Math.max(0, (fx - label) / plotW)) * total));
  };
  const pct = at === null ? 0 : (x(at) / W) * 100;
  return (
    <div className="rc-stages tc">
      <ChartReading value={formatSleep(asleep)} sub={<>
        <span>In bed {clock(0)} – {clock(total)}</span>
        <ChartDelta good={efficiency >= 85}>{efficiency}% asleep</ChartDelta>
      </>} />
      <div className="tc-plot" style={{ padding: "10px 10px 4px" }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg tc-svg" role="img" aria-label={`Sleep stages through the night, ${runs.length} changes`}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)}>
          {(["awake", "rem", "light", "deep"] as HypnoStage[]).map((s) => (
            <g key={s}>
              <rect x={label} y={y(s)} width={plotW} height={laneH} rx="5" fill="var(--bg2)" />
              <text x="0" y={y(s) + laneH / 2 + 3.5} fontSize="10.5" fontWeight="700" fill="var(--text2)">{STAGE_LABEL[s]}</text>
            </g>
          ))}
          {ticks.map((m) => <line key={`g${m}`} x1={x(m)} x2={x(m)} y1={top} y2={H - axis} stroke="var(--line)" strokeDasharray="2 4" />)}
          {runs.slice(1).map((r, i) => {
            const prev = runs[i]!;
            const [a, b] = [y(prev.stage), y(r.stage)].sort((p, q) => p - q);
            return <line key={`v${i}`} x1={x(r.start)} x2={x(r.start)} y1={a! + laneH / 2} y2={b! + laneH / 2} stroke="var(--line2)" strokeWidth="1.5" />;
          })}
          {runs.map((r, i) => (
            <rect key={i} x={x(r.start) + 0.5} y={y(r.stage) + 3} width={Math.max(1.5, x(r.minutes) - label - 1)} height={laneH - 6} rx="4"
              fill={STAGE_COLOURS[r.stage]} opacity={shown && shown !== r ? 0.35 : 1} />
          ))}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={H - axis + 2} stroke="var(--text)" strokeWidth="1" opacity=".6" />}
          {ticks.map((m) => <text key={m} x={x(m)} y={H - 5} fontSize="10.5" fill="var(--text3)" textAnchor="middle" fontFamily="var(--num)">{clock(m).slice(0, 2)}:00</text>)}
        </svg>
        {shown && at !== null && <ChartPill left={`clamp(70px, ${pct}%, calc(100% - 70px))`} value={`${STAGE_LABEL[shown.stage]} · ${shown.minutes} min`} sub={`${clock(shown.start)} – ${clock(shown.start + shown.minutes)}`} />}
      </div>
      <StageKey stages={stages} />
    </div>
  );
}

/** Nights as stacked bars (deep at the bottom), with an 8-hour line. Oldest on the left. */
export function SleepBars({ days, target = 480 }: { days: RecoveryDay[]; target?: number }) {
  const nights = [...days].reverse();
  const [at, setAt] = useState<number | null>(null);
  const shown = nights[at ?? nights.length - 1];
  const slept = nights.map((d) => d.sleepMinutes).filter((m): m is number => m !== undefined);
  const avgMin = slept.length ? Math.round(slept.reduce((a, m) => a + m, 0) / slept.length) : null;
  const vsTarget = shown?.sleepMinutes !== undefined ? shown.sleepMinutes - target : null;
  const most = Math.max(target, ...slept);
  const hours = Array.from({ length: Math.ceil(most / 120) + 1 }, (_, i) => i * 120);
  return (
    <div className="tc">
      <ChartReading value={shown?.sleepMinutes !== undefined ? formatSleep(shown.sleepMinutes) : "–"} sub={<>
        <span>{at === null ? `Last night · ${dayLabel(shown!.date, { day: "numeric", month: "short" })}` : dayLabel(shown!.date)}</span>
        {vsTarget !== null && <ChartDelta good={vsTarget >= 0}>{vsTarget >= 0 ? "On target" : `${formatSleep(-vsTarget)} under ${target / 60} h`}</ChartDelta>}
      </>} />
      <BarChart label={`Sleep, last ${nights.length} nights`} selected={at ?? nights.length - 1} onSelect={setAt}
        format={(m) => `${Math.round(m / 60)} h`} ticks={hours}
        target={{ value: target, text: `TARGET ${target / 60} h` }}
        callout={shown?.sleepMinutes !== undefined ? formatSleep(shown.sleepMinutes) : "–"}
        bars={nights.map((d) => ({
          key: d.date,
          label: dayLabel(d.date, { day: "numeric" }),
          segments: d.stages
            ? STAGE_ORDER.filter((k) => k !== "awake").map((k) => ({ value: ((d.sleepMinutes ?? 0) * d.stages![k]) / Math.max(1, STAGE_ORDER.filter((s) => s !== "awake").reduce((a, s) => a + d.stages![s], 0)), colour: STAGE_COLOURS[k] }))
            : [{ value: d.sleepMinutes ?? 0, colour: "var(--viz-1)" }],
        }))} />
      {nights.some((d) => d.stages) && (
        <div className="tc-key">{STAGE_ORDER.filter((k) => k !== "awake").map((k) => <span key={k}><i style={{ background: STAGE_COLOURS[k] }} />{STAGE_LABEL[k]}</span>)}</div>
      )}
      <ChartStats items={[
        { label: "Average", value: avgMin !== null ? formatSleep(avgMin) : "–" },
        { label: "Longest", value: slept.length ? formatSleep(Math.max(...slept)) : "–" },
        { label: "On target", value: `${slept.filter((m) => m >= target).length}/${slept.length}` },
      ]} />
    </div>
  );
}

/**
 * When the client went to bed and got up, night by night: a floating bar from bedtime to wake time on
 * a clock that runs down the page, with dashed lines at their usual times. Steadier is better.
 */
export function SleepScheduleChart({ schedule }: { schedule: SleepSchedule }) {
  const [at, setAt] = useState<number | null>(null);
  const { nights } = schedule;
  const lo = Math.floor((Math.min(...nights.map((n) => n.bed)) - 30) / 60) * 60;
  const hi = Math.ceil((Math.max(...nights.map((n) => n.wake)) + 30) / 60) * 60;
  const W = 340, H = 220, left = 40, axis = 18;
  const col = (W - left) / nights.length;
  const y = (m: number) => 8 + ((m - lo) / (hi - lo)) * (H - axis - 12);
  const shown = nights[at ?? nights.length - 1]!;
  const hours = [...Array((hi - lo) / 60 + 1)].map((_, i) => lo + i * 60).filter((_, i, a) => a.length < 8 || i % 2 === 0);
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span className="tiny">{at === null ? "Last night" : dayLabel(shown.date)}</span>
        <span className="num small" style={{ fontWeight: 700 }}>{clockLabel(shown.bed)} – {clockLabel(shown.wake)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg" role="img" aria-label={`Bedtimes and wake times, usual ${clockLabel(schedule.bed)} to ${clockLabel(schedule.wake)}`}
        onPointerMove={(e) => setAt(scrubIndex(e, nights.length))} onPointerDown={(e) => setAt(scrubIndex(e, nights.length))} onPointerLeave={() => setAt(null)}>
        {hours.map((m) => (
          <g key={m}>
            <line x1={left} x2={W} y1={y(m)} y2={y(m)} stroke="var(--line)" />
            <text x="0" y={y(m) + 4} fontSize="11" fill="var(--text3)" fontFamily="var(--num)">{clockLabel(m)}</text>
          </g>
        ))}
        {[schedule.bed, schedule.wake].map((m, i) => <line key={i} x1={left} x2={W} y1={y(m)} y2={y(m)} stroke="var(--text3)" strokeDasharray="4 5" />)}
        {nights.map((n, i) => {
          const on = i === (at ?? nights.length - 1);
          const w = Math.min(18, col - 6);
          return <rect key={n.date} x={left + i * col + (col - w) / 2} y={y(n.bed)} width={w} height={Math.max(4, y(n.wake) - y(n.bed))} rx="4" fill="var(--viz-1)" opacity={on ? 1 : 0.45} />;
        })}
        {nights.map((n, i) => <text key={n.date} x={left + i * col + col / 2} y={H - 3} fontSize="11" fill={i === (at ?? nights.length - 1) ? "var(--text)" : "var(--text3)"} textAnchor="middle" fontFamily="var(--num)">{dayLabel(n.date, { weekday: "narrow" })}</text>)}
      </svg>
      <div className="tiny" style={{ marginTop: 4 }}><i className="rc-dash-key" /> Your usual: in bed {clockLabel(schedule.bed)}, up {clockLabel(schedule.wake)} · bedtime varies by ±{schedule.bedSpread} min</div>
    </div>
  );
}

/**
 * Last night's parts against the client's own usual. The centre line is their usual; the shaded band
 * is their normal spread. A dot right of centre is better than usual, left is worse, whatever the metric.
 */
export function BalanceRows({ items }: { items: Contributor[] }) {
  const pos = (z: number) => 50 + (z / 2.5) * 46;
  const state = (z: number) => (z >= -0.5 ? "var(--good)" : z >= -1.25 ? "var(--warn)" : "var(--crit)");
  return (
    <div className="rc-balance" role="list">
      <div className="rc-balance-scale tiny" aria-hidden><span>Worse</span><span>Your usual</span><span>Better</span></div>
      {items.map((c) => (
        <div key={c.key} className="rc-balance-row" role="listitem" aria-label={`${c.label} ${c.value}, ${c.note}`}>
          <div className="rc-balance-head"><span>{c.label}</span><b className="num">{c.value}</b></div>
          <div className="rc-balance-track">
            <i className="rc-balance-usual" />
            <i className="rc-balance-mid" />
            <i className="rc-balance-fill" style={{ left: `${Math.min(50, pos(c.score))}%`, width: `${Math.abs(pos(c.score) - 50)}%`, background: state(c.score) } as CSSProperties} />
            <i className="rc-balance-dot" style={{ left: `${pos(c.score)}%`, background: state(c.score) }} />
          </div>
          <span className="tiny" style={{ color: c.score < -0.5 ? "var(--text)" : undefined }}>{c.note}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * This week's training against the client's usual week, on a scale with the common coaching zones:
 * lighter than usual, in balance, building fast, big jump. The needle sits at this week's ratio.
 */
export function BalanceScale({ balance }: { balance: TrainingBalance }) {
  const lo = 0.4, hi = 2;
  const pct = (v: number) => ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
  const zones: [BalanceZone, number, number, string][] = [["under", lo, 0.8, "var(--text3)"], ["sweet", 0.8, 1.3, "var(--good)"], ["building", 1.3, 1.5, "var(--warn)"], ["spike", 1.5, hi, "var(--crit)"]];
  const colour = zones.find((z) => z[0] === balance.zone)![3];
  return (
    <div className="rc-scale">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="rc-scale-word" style={{ color: colour }}>{BALANCE_LABEL[balance.zone]}</span>
        <b className="num" style={{ fontSize: 22 }}>{balance.ratio.toFixed(2)}<small className="tiny" style={{ fontWeight: 600 }}> × usual</small></b>
      </div>
      <div className="rc-scale-track" role="img" aria-label={`This week ${balance.ratio.toFixed(2)} times your usual week: ${BALANCE_LABEL[balance.zone]}`}>
        {zones.map(([z, a, b, c]) => <i key={z} style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%`, background: c, opacity: z === balance.zone ? 0.9 : 0.28 }} />)}
        <u style={{ left: `${Math.min(98.5, Math.max(1.5, pct(balance.ratio)))}%` }} />
      </div>
      <div className="rc-scale-ticks tiny num">{[0.8, 1, 1.3, 1.5].map((v) => <span key={v} style={{ left: `${pct(v)}%` }}>{v.toFixed(1)}</span>)}</div>
      <div className="rc-scale-foot">
        <div><span className="tiny">Last 7 days</span><b className="num">{balance.week.toLocaleString("en-GB")}</b></div>
        <div><span className="tiny">Usual week</span><b className="num">{balance.usualWeek.toLocaleString("en-GB")}</b></div>
      </div>
    </div>
  );
}

/**
 * Training load and the next morning's recovery, one above the other on the same days. Two measures,
 * two charts sharing a time line (never two scales on one plot), so a hard day lines up with the
 * morning after it. Drag across either to read a day.
 */
export function LoadRecoveryChart({ days }: { days: LoadDay[] }) {
  const [at, setAt] = useState<number | null>(null);
  const n = days.length;
  const W = 340, loadH = 64, recH = 96, gap = 18, axis = 18;
  const H = loadH + gap + recH + axis;
  const col = W / n;
  const maxLoad = Math.max(1, ...days.map((d) => d.load));
  const shownI = at ?? n - 1;
  const shown = days[shownI]!;
  const pts = days.map((d, i) => ({ i, v: d.recoveryScore })).filter((p): p is { i: number; v: number } => p.v !== undefined);
  const floor = Math.max(0, Math.floor((Math.min(100, ...pts.map((p) => p.v)) - 10) / 10) * 10);
  const ry = (v: number) => loadH + gap + 14 + (1 - (v - floor) / (100 - floor)) * (recH - 14);
  const cx = (i: number) => i * col + col / 2;
  const band = (v: number) => (v >= 67 ? "var(--good)" : v >= 34 ? "var(--warn)" : "var(--crit)");
  const move = (e: PointerEvent<SVGSVGElement>) => setAt(scrubIndex(e, n));
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6, gap: 8 }}>
        <span className="tiny">{at === null ? "Today" : dayLabel(shown.date)}</span>
        <span className="small num" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
          <span style={{ color: "var(--text2)", fontWeight: 600 }}>Load </span>{Math.round(shown.load)}
          <span style={{ color: "var(--text2)", fontWeight: 600 }}> · Recovery </span>{shown.recoveryScore ?? "–"}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg" role="img" aria-label={`Training load and recovery over the last ${n} days`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        <text x="0" y="10" fontSize="11" fill="var(--text3)">Training load</text>
        <line x1="0" x2={W} y1={loadH} y2={loadH} stroke="var(--line)" />
        {days.map((d, i) => d.load > 0 && (
          <rect key={d.date} x={i * col + col * 0.2} width={col * 0.6} y={loadH - Math.max(3, (d.load / maxLoad) * (loadH - 18))} height={Math.max(3, (d.load / maxLoad) * (loadH - 18))} rx="3"
            fill="var(--viz-2)" opacity={i === shownI ? 1 : 0.55} />
        ))}
        <text x="0" y={loadH + gap + 10} fontSize="11" fill="var(--text3)">Recovery</text>
        {[34, 67].filter((v) => v > floor).map((v) => <line key={v} x1="0" x2={W} y1={ry(v)} y2={ry(v)} stroke="var(--line)" strokeDasharray="2 4" />)}
        <line x1="0" x2={W} y1={ry(floor)} y2={ry(floor)} stroke="var(--line)" />
        <path d={smoothPath(pts.map((p) => [cx(p.i), ry(p.v)] as const))} fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeLinecap="round" />
        {pts.map((p) => <circle key={p.i} cx={cx(p.i)} cy={ry(p.v)} r={p.i === shownI ? 5.5 : 3} fill={band(p.v)} stroke="var(--card)" strokeWidth="2" />)}
        <line x1={cx(shownI)} x2={cx(shownI)} y1="14" y2={H - axis} stroke="var(--text2)" strokeWidth="1" opacity={at === null ? 0 : 1} />
        {days.map((d, i) => (i === n - 1 || (new Date(`${d.date}T12:00:00`).getDay() === 1 && i < n - 4)) && (
          <text key={d.date} x={cx(i)} y={H - 4} fontSize="11" fill="var(--text3)" textAnchor={i === n - 1 ? "end" : "middle"} fontFamily="var(--num)">{i === n - 1 ? "Today" : dayLabel(d.date, { day: "numeric", month: "short" })}</text>
        ))}
      </svg>
      <div className="rc-legend tiny"><span><i style={{ background: "var(--viz-2)" }} />Training load (minutes × effort)</span><span><i style={{ background: "var(--viz-1)", height: 2 }} />Recovery score</span></div>
    </div>
  );
}

/** Four weeks at a glance: one square per morning, Monday first, filled by how recovered the client was. */
export function RecoveryCalendar({ days, today }: { days: RecoveryDay[]; today: string }) {
  const [at, setAt] = useState<string | null>(null);
  const by = new Map(days.map((d) => [d.date, d]));
  const end = new Date(`${today}T12:00:00`);
  const start = new Date(end);
  start.setDate(start.getDate() - 27);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const cells: string[] = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) cells.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  const score = (d?: RecoveryDay) => d?.recoveryScore ?? d?.sleepScore;
  const fill = (v?: number) => (v === undefined ? "var(--bg2)" : v >= 67 ? "var(--good)" : v >= 34 ? "var(--warn)" : "var(--crit)");
  const shown = at ? by.get(at) : undefined;
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <span className="tiny">{at ? dayLabel(at) : "Tap a day"}</span>
        <span className="small num" style={{ fontWeight: 700 }}>{at ? (score(shown) !== undefined ? `${score(shown)} · ${shown?.sleepMinutes ? formatSleep(shown.sleepMinutes) : ""}` : "No data") : ""}</span>
      </div>
      <div className="rc-cal">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="tiny">{d}</span>)}
        {cells.map((c) => {
          const v = score(by.get(c));
          return (
            <button key={c} type="button" className={`rc-cal-day ${c === today ? "today" : ""} ${c === at ? "on" : ""}`} aria-label={`${dayLabel(c)}: ${v ?? "no data"}`}
              style={{ "--f": fill(v) } as CSSProperties} onClick={() => setAt(at === c ? null : c)}>
              <span className="num">{v ?? ""}</span>
            </button>
          );
        })}
      </div>
      <div className="rc-legend tiny"><span><i style={{ background: "var(--good)" }} />67+ recovered</span><span><i style={{ background: "var(--warn)" }} />34–66</span><span><i style={{ background: "var(--crit)" }} />Under 34</span></div>
    </div>
  );
}

/**
 * A metric over the last weeks: each morning as a dot, the 7-day average as a smooth line, the client's
 * usual range (mean ± 1 sd) shaded, real values on the axis and dates along the bottom. Mornings outside
 * the usual range are picked out. Drag to read a day.
 */
export function TrendChart({ days, value, colour, unit, usual, lowerIsBetter = false, label }: {
  days: RecoveryDay[];
  value: (d: RecoveryDay) => number | undefined;
  colour: string;
  unit: string;
  usual: Baseline | null;
  lowerIsBetter?: boolean;
  label: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const pts = [...days].reverse().map((d) => ({ d, v: value(d) })).filter((p): p is { d: RecoveryDay; v: number } => typeof p.v === "number");
  if (pts.length < 2) return null;
  const W = 340, H = 150, top = 10, bottom = 20, right = 30;
  const vals = pts.map((p) => p.v);
  const lo0 = Math.min(...vals, usual ? usual.mean - usual.sd : Infinity);
  const hi0 = Math.max(...vals, usual ? usual.mean + usual.sd : -Infinity);
  const pad = Math.max(1, (hi0 - lo0) * 0.12);
  const lo = lo0 - pad, hi = hi0 + pad;
  // Spaced by date, so a missed morning leaves a gap rather than squeezing the line.
  const t0 = new Date(`${pts[0]!.d.date}T12:00:00`).getTime();
  const span = Math.max(1, (new Date(`${pts.at(-1)!.d.date}T12:00:00`).getTime() - t0) / 864e5);
  const dayN = (p: { d: RecoveryDay }) => Math.round((new Date(`${p.d.date}T12:00:00`).getTime() - t0) / 864e5);
  const x = (n: number) => 4 + (n / span) * (W - right - 8);
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
  // 7-day average ending each morning.
  const avg = pts.map((p, i) => {
    const w = pts.slice(0, i + 1).filter((q) => dayN(p) - dayN(q) < 7);
    return [x(dayN(p)), y(w.reduce((a, q) => a + q.v, 0) / w.length)] as const;
  });
  const shown = at ?? pts.length - 1;
  const p = pts[shown]!;
  const off = (v: number) => (usual ? (lowerIsBetter ? v > usual.mean + usual.sd : v < usual.mean - usual.sd) : false);
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    pts.forEach((q, i) => { if (Math.abs(x(dayN(q)) - fx) < Math.abs(x(dayN(pts[best]!)) - fx)) best = i; });
    setAt(best);
  };
  const ticks = niceTicks(lo, hi, 3);
  const weeks = pts.filter((q) => new Date(`${q.d.date}T12:00:00`).getDay() === 1 && dayN(q) > 2 && dayN(q) < span - 3);
  const avgNow = Math.round((hi - lo) * (1 - (avg[shown]![1] - top) / (H - top - bottom)) + lo);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const vsUsual = usual ? r1(p.v - usual.mean) : null;
  const goodVsUsual = vsUsual === null || vsUsual === 0 ? null : lowerIsBetter ? vsUsual < 0 : vsUsual > 0;
  const area = `${smoothPath(avg)}L${avg.at(-1)![0].toFixed(1)} ${H - bottom}L${avg[0]![0].toFixed(1)} ${H - bottom}Z`;
  const pct = (x(dayN(p)) / W) * 100;
  return (
    <div className="tc">
      <ChartReading value={r1(p.v)} unit={unit} sub={<>
        <span>{at === null ? `Latest · ${dayLabel(p.d.date, { day: "numeric", month: "short" })}` : dayLabel(p.d.date)}</span>
        {vsUsual !== null && <ChartDelta good={goodVsUsual}>{vsUsual > 0 ? "+" : vsUsual < 0 ? "−" : "±"}{Math.abs(vsUsual)} vs your usual</ChartDelta>}
      </>} />
      <div className="rc-legend tiny" >
        <span><i style={{ background: colour, height: 2.5, width: 14 }} />7-day average</span>
        <span><i style={{ background: "var(--card)", border: `1.5px solid ${colour}`, borderRadius: "50%", width: 7, height: 7 }} />Each morning</span>
        {usual && <span><i className="rc-usual-key" style={{ margin: 0 }} />Your usual</span>}
        {usual && <span><i style={{ background: "var(--crit)", borderRadius: "50%", width: 7, height: 7 }} />Outside it</span>}
      </div>
      <div className="tc-plot">
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg tc-svg" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setAt(null)} role="img" aria-label={label}>
        <defs>
          <linearGradient id={`rt${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: colour, stopOpacity: 0.26 }} />
            <stop offset="1" style={{ stopColor: colour, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1="0" x2={W - right} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={W - right + 4} y={y(v) + 3.5} fontSize="10" fill="var(--text3)" fontFamily="var(--num)">{Math.round(v)}</text>
          </g>
        ))}
        {usual && <rect x="0" width={W - right} y={y(usual.mean + usual.sd)} height={Math.max(2, y(usual.mean - usual.sd) - y(usual.mean + usual.sd))} fill="var(--text3)" opacity=".1" />}
        {usual && <line x1="0" x2={W - right} y1={y(usual.mean)} y2={y(usual.mean)} stroke="var(--text3)" strokeDasharray="4 4" />}
        {pts.map((q, i) => i > 0 && dayN(q) - dayN(pts[i - 1]!) === 1 && (
          <line key={`l${i}`} x1={x(dayN(pts[i - 1]!))} y1={y(pts[i - 1]!.v)} x2={x(dayN(q))} y2={y(q.v)} stroke={colour} strokeOpacity=".3" strokeWidth="1" />
        ))}
        <path d={area} fill={`url(#rt${gid})`} />
        <path d={smoothPath(avg)} fill="none" stroke={colour} strokeWidth="2.5" strokeLinecap="round" />
        {pts.map((q, i) => (
          <circle key={q.d.date} cx={x(dayN(q))} cy={y(q.v)} r={i === shown ? 5 : 2.75} fill={off(q.v) ? "var(--crit)" : i === shown ? colour : "var(--card)"} stroke={off(q.v) ? "var(--card)" : colour} strokeWidth={i === shown ? 2 : 1.5} />
        ))}
        {at !== null && <line x1={x(dayN(p))} x2={x(dayN(p))} y1={top - 6} y2={H - bottom} stroke="var(--text2)" strokeWidth="1" />}
        {weeks.map((q) => <text key={q.d.date} x={x(dayN(q))} y={H - 5} fontSize="10" fill="var(--text3)" textAnchor="middle" fontFamily="var(--num)">{dayLabel(q.d.date, { day: "numeric", month: "short" })}</text>)}
        <text x={W - right} y={H - 5} fontSize="10" fill="var(--text3)" textAnchor="end" fontFamily="var(--num)">Today</text>
      </svg>
      {at !== null && <ChartPill left={`clamp(60px, ${pct}%, calc(100% - 60px))`} value={`${r1(p.v)} ${unit}`} sub={dayLabel(p.d.date, { day: "numeric", month: "short" })} />}
      </div>
      <ChartStats items={[
        { label: "7-day", value: avgNow },
        { label: "Usual", value: usual ? Math.round(usual.mean) : "–" },
        { label: lowerIsBetter ? "Lowest" : "Highest", value: r1(lowerIsBetter ? Math.min(...vals) : Math.max(...vals)) },
        { label: "Days", value: pts.length },
      ]} />
    </div>
  );
}

/**
 * The last fortnight, one column per morning: the score as a bar coloured by band, and resting heart rate as
 * numbered dots on a dashed line in its own lane above (two lanes on one time line, never two scales on one plot).
 * Tap a column, or step with the arrows, to read a day. Bars rise and dots pop in when it opens.
 */
export function ReadinessBars({ days, scoreName = "Readiness", n = 10 }: { days: RecoveryDay[]; scoreName?: string; n?: number }) {
  // Oldest first, only mornings with a score.
  const cols = [...days].filter((d) => (d.recoveryScore ?? d.sleepScore) !== undefined).sort((a, b) => a.date.localeCompare(b.date)).slice(-n);
  const [sel, setSel] = useState(cols.length - 1);
  if (cols.length < 2) return null;
  const i = Math.min(sel, cols.length - 1);
  const W = 340, hrLane = 44, gap = 10, barH = 112, base = hrLane + gap + barH, H = base + 24;
  const plotW = W - 24;
  const col = plotW / cols.length;
  const cx = (k: number) => k * col + col / 2;
  const score = (d: RecoveryDay) => (d.recoveryScore ?? d.sleepScore)!;
  const band = (v: number) => (v >= 67 ? "var(--good)" : v >= 34 ? "var(--warn)" : "var(--crit)");
  const hrs = cols.map((d) => d.restingHr).filter((v): v is number => v !== undefined);
  const hrLo = Math.min(...hrs), hrHi = Math.max(...hrs);
  const hy = (v: number) => 12 + (hrHi === hrLo ? 0.5 : 1 - (v - hrLo) / (hrHi - hrLo)) * (hrLane - 24);
  const hrPts = cols.map((d, k) => (d.restingHr === undefined ? null : ([cx(k), hy(d.restingHr)] as const)));
  const d = cols[i]!;
  const step = (k: number) => setSel(Math.max(0, Math.min(cols.length - 1, k)));
  const scores = cols.map(score);
  const avgScore = Math.round(scores.reduce((x, v) => x + v, 0) / scores.length);
  const vsAvg = score(d) - avgScore;
  const bandName = (v: number) => (v >= 67 ? "Ready" : v >= 34 ? "Take care" : "Rest");
  return (
    <div className="rb tc">
      <ChartReading value={score(d)} unit={`/ 100 ${scoreName.toLowerCase()}`} sub={<>
        <span>{i === cols.length - 1 ? `Latest · ${dayLabel(d.date, { day: "numeric", month: "short" })}` : dayLabel(d.date)}</span>
        <ChartDelta good={score(d) >= 67 ? true : score(d) < 34 ? false : null}>{bandName(score(d))}</ChartDelta>
        {vsAvg !== 0 && <span className="num">{vsAvg > 0 ? "+" : "−"}{Math.abs(vsAvg)} vs average</span>}
      </>} />
      <div className="rb-days">
        <button type="button" className="rb-side" onClick={() => step(i - 1)} disabled={i === 0} aria-label="Previous day">{i > 0 ? dayLabel(cols[i - 1]!.date) : ""}</button>
        <div className="rb-now"><span>{dayLabel(d.date)}</span></div>
        <button type="button" className="rb-side r" onClick={() => step(i + 1)} disabled={i === cols.length - 1} aria-label="Next day">{i < cols.length - 1 ? dayLabel(cols[i + 1]!.date) : ""}</button>
      </div>
      <div className="tc-plot" style={{ padding: "12px 10px 6px" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart-svg rb-svg" role="img" aria-label={`${scoreName} and resting heart rate, last ${cols.length} mornings`}
        onPointerDown={(e) => setSel(scrubIndex(e, cols.length))}>
        {[34, 67].map((g) => <g key={g}><line x1="0" x2={plotW} y1={base - (g / 100) * (barH - 6)} y2={base - (g / 100) * (barH - 6)} stroke="var(--line2)" strokeDasharray="3 4" /><text x={plotW + 4} y={base - (g / 100) * (barH - 6) + 3.5} fontSize="10" fill="var(--text3)" fontFamily="var(--num)">{g}</text></g>)}
        {cols.map((c, k) => {
          const h = Math.max(6, (score(c) / 100) * (barH - 6));
          return (
            <rect key={c.date} className="rb-bar" style={{ animationDelay: `${k * 45}ms` } as CSSProperties} x={cx(k) - col * 0.34} width={col * 0.68} y={base - h} height={h} rx="6"
              fill={band(score(c))} opacity={k === i ? 1 : 0.5} stroke={k === i ? "var(--text)" : "none"} strokeWidth="1.5" />
          );
        })}
        <line x1="0" x2={plotW} y1={base - 0.5} y2={base - 0.5} stroke="var(--line2)" />
        {cols.map((c, k) => <text key={`x${c.date}`} x={cx(k)} y={H - 6} textAnchor="middle" fontSize="10" fontWeight={k === i ? 700 : 500} fill={k === i ? "var(--text)" : "var(--text3)"} fontFamily="var(--num)">{new Date(`${c.date}T12:00:00`).getDate()}</text>)}
        {hrPts.map((p, k) => k > 0 && p && hrPts[k - 1] && (
          <line key={`h${k}`} x1={hrPts[k - 1]![0]} y1={hrPts[k - 1]![1]} x2={p[0]} y2={p[1]} stroke="var(--text3)" strokeWidth="1.5" strokeDasharray="3 3" />
        ))}
        {cols.map((c, k) => c.restingHr !== undefined && (
          <g key={`d${c.date}`} className="rb-dot" style={{ animationDelay: `${300 + k * 45}ms` } as CSSProperties}>
            <circle cx={cx(k)} cy={hy(c.restingHr)} r={k === i ? 11.5 : 10} fill={k === i ? "var(--text)" : "var(--card)"} stroke="var(--line2)" strokeWidth="1" />
            <text x={cx(k)} y={hy(c.restingHr) + 3.6} textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="var(--num)" fill={k === i ? "var(--card)" : "var(--text)"}>{c.restingHr}</text>
          </g>
        ))}
      </svg>
      </div>
      <div className="tc-key"><span><i style={{ background: "var(--good)" }} />67+ ready</span><span><i style={{ background: "var(--warn)" }} />34–66</span><span><i style={{ background: "var(--crit)" }} />Under 34</span><span><i style={{ background: "var(--card)", boxShadow: "inset 0 0 0 1.5px var(--text3)" }} />Resting HR</span></div>
      <ChartStats items={[
        { label: "Average", value: avgScore },
        { label: "Best", value: Math.max(...scores) },
        { label: "Ready days", value: `${scores.filter((v) => v >= 67).length}/${scores.length}` },
        { label: "Resting HR", value: d.restingHr ?? "–" },
      ]} />
    </div>
  );
}
