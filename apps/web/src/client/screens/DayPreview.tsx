import { dayPreview, exerciseFor, exerciseProgress, type Exercise, type SessionSets, type Workout } from "@apex/core";
import { Icons, Label, Sheet, SwipeStart, useUnits } from "@apex/ui";
import { Fragment, useMemo, useState } from "react";
import { ExerciseInfoSheet } from "./ExerciseCard";

/** One exercise row: picture, name, sets × reps. Shared by the day preview and the in-workout overview. */
export function PreviewThumb({ exercise }: { exercise: Exercise }) {
  return exercise.video?.poster
    ? <img className="dp-thumb" src={exercise.video.poster} alt="" loading="lazy" decoding="async" />
    : <span className="dp-thumb ico" aria-hidden="true"><Icons.figure width={24} height={24} /></span>;
}

/** Before a day starts: what it holds (time, sets, kit) and every exercise in order. Tap a row for anatomy and how-to. */
export function DayPreviewSheet({ workout, when, state, onStart, onClose }: {
  workout: Pick<Workout, "name" | "items" | "minutes">; when: string; state: "today" | "done" | "next"; onStart?: () => void; onClose: () => void;
}) {
  const u = useUnits();
  const p = useMemo(() => dayPreview(workout, exerciseFor, u.weight, (kg) => u.w(kg)), [workout, u]);
  const [info, setInfo] = useState<Exercise | null>(null);
  if (info) return <ExerciseInfoSheet exercise={info} onClose={() => setInfo(null)} />;
  return (
    <Sheet onClose={onClose} label={`${workout.name}: what's in it`}>
      <div className="row"><Label kind="dec">Coach decision</Label><span className="tiny">{when}{state === "done" ? " · done" : state === "next" ? " · planned" : " · today"}</span></div>
      <div className="dp-hero"><h2 className="h2">{workout.name}</h2><img className="art-pop" src="/home/stopwatch.webp" alt="" /></div>
      <div className="dp-facts">
        <span style={{ ["--tint" as string]: "var(--viz-1)" }}><Icons.clock /><b className="num">{p.minutes}</b> min</span>
        <span style={{ ["--tint" as string]: "var(--viz-2)" }}><Icons.figure /><b className="num">{p.rows.filter((r) => !r.warmup).length}</b> exercises</span>
        <span style={{ ["--tint" as string]: "var(--viz-3)" }}><Icons.check /><b className="num">{p.sets}</b> sets</span>
      </div>
      {p.equipment.length > 0 && (
        <div className="dp-kit"><span className="tiny">You'll need</span>{p.equipment.map((e) => <span key={e} className="chip">{e}</span>)}</div>
      )}
      <ol className="dp-list">
        {p.rows.map((r, i) => (
          <Fragment key={r.key}>
          {r.warmup && i === 0 && <li className="dp-sect"><Icons.flame width={14} height={14} /> Warm-up, before set 1</li>}
          {!r.warmup && p.rows[i - 1]?.warmup && <li className="dp-sect dp-train"><Icons.train width={14} height={14} /> Training</li>}
          <li className={r.linked ? "linked" : r.warmup ? "warm" : undefined}>
            <button className="dp-row" onClick={() => setInfo(r.exercise)} aria-label={`${r.exercise.name}, ${r.line}. Open anatomy and how-to`}>
              <span className="dp-no num">{r.linked || r.warmup ? r.group : i + 1 - p.rows.filter((x) => x.warmup).length}</span>
              <PreviewThumb exercise={r.exercise} />
              <span className="grow"><b>{r.exercise.name}</b><span className="small num">{r.line}</span>{r.exercise.muscles.length > 0 && <span className="tiny">{r.exercise.muscles.slice(0, 3).join(" · ")}</span>}</span>
              <Icons.forward />
            </button>
          </li>
          </Fragment>
        ))}
      </ol>
      {state === "today" && onStart && (
        <>
          <SwipeStart solid label="Swipe to start" onStart={onStart} />
          <button className="btn act block" onClick={onStart}><Icons.play width={16} height={16} /> Start workout</button>
        </>
      )}
      {state !== "today" && <button className="btn ghost block" onClick={onClose}>Close</button>}
    </Sheet>
  );
}

/** Inside the workout: every exercise with its sets done. Tap one to jump straight to it. */
export function WorkoutOverviewSheet({ workout, sets, current, onPick, onClose }: {
  workout: Workout; sets: SessionSets; current: number; onPick: (i: number) => void; onClose: () => void;
}) {
  const u = useUnits();
  const p = useMemo(() => dayPreview(workout, exerciseFor, u.weight, (kg) => u.w(kg)), [workout, u]);
  const prog = exerciseProgress(workout.items, sets);
  const doneSets = prog.reduce((n, x) => n + Math.min(x.done, x.of), 0);
  return (
    <Sheet onClose={onClose} label="Workout overview">
      <div className="row"><Label kind="data">Data</Label><span className="tiny num">{doneSets} of {p.sets} sets done</span></div>
      <div className="dp-hero"><h2 className="h2">{workout.name}</h2><img className="art-pop" src="/home/kettlebell.webp" alt="" /></div>
      <div className="hm-bar dp-prog" aria-hidden="true"><i style={{ width: `${p.sets ? Math.round((doneSets / p.sets) * 100) : 0}%` }} /></div>
      <ol className="dp-list">
        {p.rows.map((r, i) => {
          const g = prog[i];
          return (
            <li key={r.key} className={`${r.linked ? "linked" : ""}${i === current ? " now" : ""}${g?.complete ? " done" : ""}`}>
              <button className="dp-row" onClick={() => onPick(i)} aria-current={i === current ? "step" : undefined} aria-label={`${r.exercise.name}, ${g?.done ?? 0} of ${g?.of ?? 0} sets done. Go to it`}>
                <span className="dp-no num">{g?.complete ? <Icons.check width={14} height={14} strokeWidth={2.6} /> : r.linked ? r.group : i + 1}</span>
                <PreviewThumb exercise={r.exercise} />
                <span className="grow"><b>{r.exercise.name}</b><span className="small num">{r.line}</span></span>
                <span className="dp-count num">{g?.done ?? 0}/{g?.of ?? 0}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <button className="btn ghost block" onClick={onClose}>Back to my set</button>
    </Sheet>
  );
}
