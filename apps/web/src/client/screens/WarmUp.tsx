import { exerciseFor, timedSeconds, type WorkoutItem } from "@apex/core";
import { Icons, Label, SwipeRow, SwipeStart, SwipeTip } from "@apex/ui";
import { useEffect, useState } from "react";
import { PreviewThumb } from "./DayPreview";
import { ExerciseInfoSheet } from "./ExerciseCard";
import type { Exercise } from "@apex/core";

/** The coach's warm-up, before set 1: timed moves count down, rep moves are ticked. Skip any time. */
export function WarmUp({ items, coachName, onDone, onExit }: { items: WorkoutItem[]; coachName: string; onDone: () => void; onExit: () => void }) {
  const [done, setDone] = useState<Record<string, number>>({});
  const [timer, setTimer] = useState<{ key: string; left: number; total: number } | null>(null);
  const [info, setInfo] = useState<Exercise | null>(null);
  const count = (it: WorkoutItem) => done[it.key] ?? 0;
  const current = items.find((it) => count(it) < it.sets);
  const tick = (it: WorkoutItem) => setDone((d) => ({ ...d, [it.key]: Math.min(it.sets, (d[it.key] ?? 0) + 1) }));
  const untick = (it: WorkoutItem) => setDone((d) => ({ ...d, [it.key]: 0 }));

  useEffect(() => {
    if (!timer) return;
    if (timer.left <= 0) {
      const it = items.find((x) => x.key === timer.key);
      if (it) tick(it);
      navigator.vibrate?.(120);
      setTimer(null);
      return;
    }
    const id = window.setTimeout(() => setTimer((t) => (t ? { ...t, left: t.left - 1 } : t)), 1000);
    return () => window.clearTimeout(id);
  }, [timer]); // eslint-disable-line react-hooks/exhaustive-deps

  const minutes = Math.max(1, Math.round(items.reduce((n, it) => n + it.sets * (timedSeconds(it.reps) ?? 40), 0) / 60));
  const go = () => {
    if (!current) return onDone();
    const secs = timedSeconds(current.reps);
    if (secs) setTimer({ key: current.key, left: secs, total: secs });
    else tick(current);
  };
  const curSecs = current ? timedSeconds(current.reps) : null;

  if (info) return <ExerciseInfoSheet exercise={info} onClose={() => setInfo(null)} />;
  return (
    <div className="shell">
      <main className="main wu" style={{ paddingBottom: 120 }}>
        <div className="wu-top">
          <button className="iconbtn" onClick={onExit} aria-label="Exit workout"><Icons.close width={18} height={18} /></button>
          <span className="row" style={{ gap: 8 }}><Label kind="dec">Coach decision</Label><span className="tiny">from {coachName}</span></span>
        </div>
        <div className="wu-head">
          <div className="grow"><span className="tiny wu-kick">Before set 1</span><h1 className="h1">Warm-up</h1><p className="small">{items.length} move{items.length === 1 ? "" : "s"} · about {minutes} min, then your first set</p></div>
          <img className="art-pop" src="/home/warmup.webp" alt="" />
        </div>
        {timer && (
          <div className="wu-timer" role="timer" aria-live="polite">
            <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" className="bg" /><circle cx="60" cy="60" r="52" className="fg" style={{ strokeDashoffset: 327 * (1 - timer.left / timer.total) }} /></svg>
            <b className="num">{timer.left}</b><span className="tiny">{exerciseFor(items.find((x) => x.key === timer.key) as WorkoutItem).name}</span>
            <button className="link" onClick={() => setTimer(null)}>Stop</button>
          </div>
        )}
        <ol className="dp-list wu-list">
          {items.map((it) => {
            const ex = exerciseFor(it);
            const n = count(it);
            const full = n >= it.sets;
            return (
              <li key={it.key} className={`${full ? "done" : ""}${current?.key === it.key ? " now" : ""}`}>
                <SwipeRow right={{ label: full ? "Undo" : "Done", tone: full ? "var(--text3)" : "var(--good)", icon: <Icons.check strokeWidth={2.4} />, onAct: () => (full ? untick(it) : tick(it)) }}>
                  <div className="dp-row">
                    <span className="dp-no num">{full ? <Icons.check width={14} height={14} strokeWidth={2.6} /> : it.group}</span>
                    <button className="wu-pic" onClick={() => setInfo(ex)} aria-label={`${ex.name}: how to do it`}><PreviewThumb exercise={ex} /></button>
                    <span className="grow"><b>{ex.name}</b><span className="small num">{it.sets > 1 ? `${it.sets} × ` : ""}{it.reps}{it.sets > 1 ? ` · ${n}/${it.sets}` : ""}</span>{it.note && <span className="tiny">{it.note}</span>}</span>
                    <button className={`tick ${full ? "on" : ""}`} onClick={() => (full ? untick(it) : tick(it))} aria-label={`${full ? "Undo" : "Done"}: ${ex.name}`}><Icons.check width={20} height={20} strokeWidth={2.25} /></button>
                  </div>
                </SwipeRow>
              </li>
            );
          })}
        </ol>
        <SwipeTip id="warmup">Swipe a move right to tick it.</SwipeTip>
      </main>
      <div className="wu-bar">
        {current && !timer && <button className="btn act block" onClick={go}>{curSecs ? <><Icons.play width={16} height={16} /> Start {curSecs} s · {exerciseFor(current).name}</> : <><Icons.check width={16} height={16} /> Done · {exerciseFor(current).name}</>}</button>}
        {!current && <SwipeStart solid label="Swipe to start your first set" onStart={onDone} />}
        <button className="btn ghost block" onClick={onDone}>{current ? "Skip warm-up" : "Start training"}</button>
      </div>
    </div>
  );
}
