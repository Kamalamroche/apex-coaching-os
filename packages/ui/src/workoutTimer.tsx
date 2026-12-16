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

/** − 40 s + : a number the thumb can change without the keyboard. Hold-free: each tap moves one step. */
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
  /** "Round 3 of 8", "Minute 4", "As many rounds as you can" */
  name: string;
  /** 0 to 1 through this block. */
  progress: number;
  /** For the round track: rounds in all and rounds finished. */
  rounds: number;
  done: number;
  next: string | null;
}

/** The full-screen timer: bezel dial, giant clock, round track, and whatever controls go under it. */
export function TimerDial({ v, title, top, children }: { v: TimerDialView; title: string; top?: ReactNode; children?: ReactNode }) {
  const lit = Math.round(v.progress * 60);
  return (
    <div className={`wt-face ${v.tone}`}>
      <div className="wt-top">{top}</div>
      <div className="wt-title">{title}</div>
      <div className="wt-dial" role="timer" aria-label={`${v.phase} ${v.clock}`}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="wt-orbit" cx="100" cy="100" r="78" />
          {Array.from({ length: 60 }, (_, i) => {
            const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
            const big = i % 5 === 0;
            const r1 = big ? 84 : 86;
            const r2 = 96;
            return <line key={i} className={i < lit ? "on" : ""} x1={100 + r1 * Math.cos(a)} y1={100 + r1 * Math.sin(a)} x2={100 + r2 * Math.cos(a)} y2={100 + r2 * Math.sin(a)} strokeWidth={big ? 2.6 : 1.8} />;
          })}
          {v.tone !== "done" && (() => {
            const a = v.progress * Math.PI * 2 - Math.PI / 2;
            return <circle className="wt-head" cx={100 + 78 * Math.cos(a)} cy={100 + 78 * Math.sin(a)} r="3.6" />;
          })()}
        </svg>
        <div className="wt-mid">
          <span className="wt-phase">{v.phase}</span>
          <b className="num wt-clock" aria-live="off">{v.clock}</b>
          <span className="wt-name">{v.name}</span>
        </div>
      </div>
      {v.rounds > 1 && v.rounds <= 40 && (
        <div className="wt-rounds" aria-label={`${v.done} of ${v.rounds} rounds done`}>
          {Array.from({ length: v.rounds }, (_, i) => <i key={i} className={i < v.done ? "done" : i === v.done && (v.tone === "work") ? "now" : ""} />)}
        </div>
      )}
      <div className="wt-next">{v.next ? <><span>Next</span> {v.next}</> : <>&nbsp;</>}</div>
      {children}
    </div>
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
