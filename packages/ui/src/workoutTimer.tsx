import type { ReactNode } from "react";
import type { TimerKind } from "@apex/core";
import { Icons } from "./icons";
import "./workoutTimer.css";

/* Hands-free workout timer visuals: the setup tiles, the steppers and the full-screen dial. The dial is a watch
   bezel of 60 ticks that fill as the block runs: orange for work, green for rest, grey when paused. Readable at 3 m. */

/** A small picture of each timer's pattern: tall bars are work, short ones rest. */
export function TimerKindArt({ kind }: { kind: TimerKind }) {
  const bars: [number, "w" | "r"][] =
    kind === "intervals" ? [[14, "w"], [6, "r"], [14, "w"], [6, "r"], [14, "w"], [6, "r"], [14, "w"]]
      : kind === "tabata" ? [[10, "w"], [4, "r"], [10, "w"], [4, "r"], [10, "w"], [4, "r"], [10, "w"], [4, "r"], [10, "w"]]
        : kind === "emom" ? [[16, "w"], [16, "w"], [16, "w"], [16, "w"], [16, "w"]]
          : [];
  return (
    <svg className="wt-art" viewBox="0 0 64 22" aria-hidden="true">
      {kind === "amrap" || kind === "fortime" ? (
        <>
          <rect x="2" y="8" width="60" height="6" rx="3" className="r" />
          <rect x="2" y="8" width={kind === "amrap" ? 60 : 38} height="6" rx="3" className="w" />
          {kind === "fortime" && <rect x="56" y="3" width="2.5" height="16" rx="1.2" className="cap" />}
        </>
      ) : (
        bars.map(([h, k], i) => {
          const w = kind === "emom" ? 10 : kind === "tabata" ? 5 : 7;
          const gap = kind === "emom" ? 3 : 2;
          const total = bars.reduce((a, [, kk]) => a + (kk === "w" ? w : kind === "tabata" ? 3 : 4) + gap, -gap);
          const x0 = (64 - total) / 2 + bars.slice(0, i).reduce((a, [, kk]) => a + (kk === "w" ? w : kind === "tabata" ? 3 : 4) + gap, 0);
          return <rect key={i} x={x0} y={20 - h} width={k === "w" ? w : kind === "tabata" ? 3 : 4} height={h} rx="1.5" className={k} />;
        })
      )}
    </svg>
  );
}

/** Work  [ − 0:40 + ] : a number the thumb can change without the keyboard. Each tap moves one step. */
export function TimerStepper({ label, value, shown, onChange, step, min, max }: { label: string; value: number; shown: string; onChange: (v: number) => void; step: number; min: number; max: number }) {
  return (
    <div className="wt-step">
      <span className="wt-step-label">{label}</span>
      <div className="wt-step-row">
        <button type="button" aria-label={`Less ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
        <b className="num" aria-live="polite">{shown}</b>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </div>
    </div>
  );
}

export interface TimerDialView {
  /** "Work", "Rest", "Get ready", "Paused", "Done" */
  phase: string;
  tone: "work" | "rest" | "ready" | "paused" | "done";
  clock: string;
  /** Under the clock: "Round 3 of 8", "Next: round 4", "Minute 4" */
  name: string;
  /** 0 to 1 through this block. */
  progress: number;
  /** For the round track: rounds in all and rounds finished. */
  rounds: number;
  done: number;
  next: string | null;
  /**
   * The face: `ticks` a bezel of 60 ticks (intervals, Tabata); `segments` one slice per round, numbered (EMOM);
   * `clock` a clock face with a mark per minute and an arc for the time gone (AMRAP, For time).
   */
  face: "ticks" | "segments" | "clock";
  /** Clock face: minutes on the clock. */
  minutes?: number;
  /** 3, 2 or 1 in the last seconds before work starts: shown big inside rings. */
  count?: number | null;
}

const P = (r: number, a: number): [number, number] => [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
const ang = (f: number) => f * Math.PI * 2 - Math.PI / 2;

function Ticks({ v }: { v: TimerDialView }) {
  const lit = Math.round(v.progress * 60);
  return (
    <>
      {Array.from({ length: 60 }, (_, i) => {
        const a = ang(i / 60);
        const [x1, y1] = P(80, a);
        const [x2, y2] = P(95, a);
        return <line key={i} className={i < lit ? "on" : ""} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={3.2} />;
      })}
    </>
  );
}

/** One slice per round (EMOM), numbered; the one running fills as the minute goes. */
function Segments({ v }: { v: TimerDialView }) {
  const n = Math.max(1, Math.min(30, v.rounds));
  const gap = n > 1 ? 0.012 : 0;
  const arc = (r0: number, r1: number, f0: number, f1: number) => {
    const [ax, ay] = P(r1, ang(f0)); const [bx, by] = P(r1, ang(f1)); const [cx, cy] = P(r0, ang(f1)); const [dx, dy] = P(r0, ang(f0));
    const large = f1 - f0 > 0.5 ? 1 : 0;
    return `M${ax} ${ay}A${r1} ${r1} 0 ${large} 1 ${bx} ${by}L${cx} ${cy}A${r0} ${r0} 0 ${large} 0 ${dx} ${dy}Z`;
  };
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const f0 = i / n + gap / 2;
        const f1 = (i + 1) / n - gap / 2;
        const cur = i === v.done && v.tone !== "done";
        const [tx, ty] = P(83, ang((i + 0.5) / n));
        return (
          <g key={i}>
            <path d={arc(70, 96, f0, f1)} className={`wt-seg ${i < v.done || v.tone === "done" ? "done" : ""} ${cur ? "cur" : ""}`} />
            {cur && v.progress > 0 && <path d={arc(70, 96, f0, f0 + (f1 - f0) * v.progress)} className="wt-seg fill" />}
            {n <= 20 && <text x={tx} y={ty} className={`wt-seg-n ${cur ? "cur" : ""}`} textAnchor="middle" dominantBaseline="central">{i + 1}</text>}
          </g>
        );
      })}
    </>
  );
}

/** A clock face with a mark per minute (numbered when it fits) and an arc for the time gone. */
function ClockFace({ v }: { v: TimerDialView }) {
  const m = Math.max(1, v.minutes ?? 12);
  const every = m <= 15 ? 1 : m <= 30 ? 5 : 10;
  const p = Math.min(0.9999, Math.max(0, v.progress));
  const [ex, ey] = P(78, ang(p));
  return (
    <>
      <circle cx="100" cy="100" r="78" className="wt-face-ring" />
      {Array.from({ length: m }, (_, i) => {
        const a = ang(i / m);
        const [x1, y1] = P(i % every === 0 ? 72 : 75, a);
        const [x2, y2] = P(82, a);
        const [tx, ty] = P(92, a);
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className="wt-face-tick" />
            {i % every === 0 && <text x={tx} y={ty} className="wt-face-n" textAnchor="middle" dominantBaseline="central">{i}</text>}
          </g>
        );
      })}
      {p > 0 && <path d={`M100 22A78 78 0 ${p > 0.5 ? 1 : 0} 1 ${ex} ${ey}`} className="wt-face-arc" />}
      {p > 0 && <circle cx={ex} cy={ey} r="3.4" className="wt-head" />}
    </>
  );
}

/** The full-screen timer: dial, giant clock, round track, and whatever controls go under it. */
export function TimerDial({ v, title, top, children }: { v: TimerDialView; title: string; top?: ReactNode; children?: ReactNode }) {
  const counting = !!v.count && v.tone !== "paused";
  return (
    <div className={`wt-face t-${v.tone} face-${v.face} ${counting ? "counting" : ""}`}>
      <div className="wt-top">{top}</div>
      <div className="wt-title">{title}</div>
      <div className="wt-dial" role="timer" aria-label={`${v.phase} ${v.clock}`}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {counting ? (
            <>
              <circle cx="100" cy="100" r="62" className="wt-ring r1" />
              <circle cx="100" cy="100" r="78" className="wt-ring r2" />
              <circle cx="100" cy="100" r="94" className="wt-ring r3" />
            </>
          ) : v.face === "segments" ? <Segments v={v} /> : v.face === "clock" ? <ClockFace v={v} /> : <Ticks v={v} />}
        </svg>
        <div className="wt-mid">
          {counting ? (
            <b key={v.count} className="wt-count">{v.count}</b>
          ) : (
            <>
              <span className="wt-phase">{v.phase}</span>
              <b className="wt-clock" aria-live="off">{v.clock}</b>
              <span className="wt-name">{v.name}</span>
            </>
          )}
        </div>
      </div>
      {counting && <div className="wt-phase wt-ready">Get ready</div>}
      {!counting && v.face !== "segments" && v.rounds > 1 && v.rounds <= 30 && (
        <div className="wt-rounds" aria-label={`${v.done} of ${v.rounds} rounds done`}>
          {Array.from({ length: v.rounds }, (_, i) => <i key={i} className={i < v.done ? "done" : i === v.done && v.tone !== "done" ? "now" : ""} />)}
        </div>
      )}
      {!counting && <div className="wt-next">{v.next ? <><span>Next</span> {v.next}</> : <>&nbsp;</>}</div>}
      {children}
    </div>
  );
}

/** AMRAP round counter: tap + (or say "round") after each round. */
export function RoundTally({ n, onAdd, onUndo }: { n: number; onAdd: () => void; onUndo: () => void }) {
  return (
    <div className="wt-tally">
      <span className="wt-tally-l">Rounds</span>
      <i />
      <b className="num" aria-live="polite">{n}</b>
      {n > 0 && <button type="button" className="wt-tally-undo" aria-label="Take one off" onClick={onUndo}>−</button>}
      <button type="button" className="wt-tally-add" aria-label="Add a round" onClick={onAdd}><Icons.plus width={20} height={20} /></button>
    </div>
  );
}

/** "Say pause or add 30 seconds": what the mic is doing, at the bottom of the screen. */
export function VoiceHint({ state, text, onClick }: { state: "listening" | "speaking" | "off" | "blocked"; text: string; onClick?: () => void }) {
  return (
    <button type="button" className={`wt-voicehint ${state}`} onClick={onClick} aria-label={state === "off" ? "Turn on listening" : "Turn off listening"}>
      <Icons.mic width={17} height={17} />
      <span>{text}</span>
      {state === "listening" && <span className="wt-wave" aria-hidden><i /><i /><i /><i /><i /></span>}
    </button>
  );
}

/** Round glass buttons under the dial: back, play or pause, next. */
export function TimerControls({ paused, done, onBack, onToggle, onNext }: { paused: boolean; done: boolean; onBack: () => void; onToggle: () => void; onNext: () => void }) {
  return (
    <div className="wt-ctrl">
      <button type="button" className="wt-round" aria-label="Back one block" onClick={onBack} disabled={done}><Icons.prev width={20} height={20} /></button>
      <button type="button" className="wt-play" aria-label={done ? "Start again" : paused ? "Resume" : "Pause"} onClick={onToggle}>
        {done ? <Icons.rotate width={28} height={28} /> : paused ? <Icons.play width={30} height={30} /> : <Icons.pause width={30} height={30} />}
      </button>
      <button type="button" className="wt-round" aria-label="Skip to next block" onClick={onNext} disabled={done}><Icons.next width={20} height={20} /></button>
    </div>
  );
}
