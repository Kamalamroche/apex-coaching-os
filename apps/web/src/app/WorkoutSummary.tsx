import { changeStatus, commentsByExercise, describeExerciseTotal, type WorkoutSummary } from "@apex/core";
import { CommentList, Icons, Label, MetricRow, MetricRows, Tint, useUnits } from "@apex/ui";
import type { CSSProperties } from "react";
import { ReadinessSummary } from "./ReadinessViz";

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toLocaleString("en-GB")}`;
/** One colour per row, from the data palette, so long lists are easy to follow. */
const VIZ = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)"];

/** Muscles worked, personal bests and the comparison with last time. Shared by the client and coach apps. */
export function WorkoutSummaryCard({ summary: s, compact = false }: { summary: WorkoutSummary; compact?: boolean }) {
  const u = useUnits();
  const top = s.muscles[0]?.sets ?? 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {s.asPlanned && <div className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Icons.check width={14} height={14} style={{ color: "var(--good)" }} /> Logged in one tap: every set done exactly as planned</div>}
      {s.readiness && <ReadinessSummary readiness={s.readiness} />}
      {s.bests.length > 0 && (
        <Tint tint="var(--act)">
          <div className="tn-head"><span className="tn-ico"><Icons.trophy /></span><h3 className="h3">{s.bests.length} new personal best{s.bests.length > 1 ? "s" : ""}</h3></div>
          {s.bests.map((b) => (
            <div key={b.exerciseId} className="small num">{b.exercise}: <b style={{ color: "var(--text)" }}>{u.fw(b.kg)}</b> (was {u.fw(b.previousKg)})</div>
          ))}
        </Tint>
      )}
      {s.comments && s.comments.length > 0 && <CommentList groups={commentsByExercise(s.comments)} />}
      {s.exercises && s.exercises.length > 0 && (
        <Tint tint="var(--viz-1)">
          <div className="tn-head"><span className="tn-ico"><Icons.train /></span><h3 className="h3">Exercises</h3><span className="num small" style={{ fontWeight: 700, color: "var(--text)" }}>{(s.totalReps ?? 0).toLocaleString("en-GB")} reps{s.totalKg ? ` · ${u.fw(s.totalKg, 0)}` : ""}</span></div>
          <div className="ws-ex">
            {s.exercises.map((e, i) => (
              <div key={e.exerciseId}>
                <span className="ws-n" style={{ "--c": VIZ[i % VIZ.length] } as CSSProperties}>{i + 1}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="small" style={{ display: "block", color: "var(--text)", fontWeight: 600 }}>{e.exercise}</span>
                  <span className="tiny num" style={{ display: "block", marginTop: 2 }}>{u.kt(describeExerciseTotal(e))}</span>
                </span>
              </div>
            ))}
          </div>
        </Tint>
      )}
      {s.muscles.length > 0 && (
        <Tint tint="var(--viz-3)">
          <div className="tn-head"><span className="tn-ico"><Icons.figure /></span><h3 className="h3">Muscles worked</h3><Label kind="data">Data</Label></div>
          <div className="ws-mus">
            {s.muscles.slice(0, compact ? 3 : 8).map((m, i) => (
              <div key={m.muscle} style={{ "--c": VIZ[i % VIZ.length] } as CSSProperties}>
                <span className="small" style={{ color: "var(--text)" }}>{m.muscle}</span>
                <div className="ws-bar"><i style={{ width: `${(m.sets / top) * 100}%`, animationDelay: `${i * 70}ms` }} /></div>
                <span className="tiny num" style={{ textAlign: "right" }}>{m.sets} sets</span>
              </div>
            ))}
          </div>
        </Tint>
      )}
      {s.vsLast && (
        <MetricRows title="Against last time">
          <MetricRow icon="plates" tint="var(--viz-2)" value={signed(u.w(s.vsLast.volumeKg, 0))} unit={` ${u.weight}`} label="Weight lifted" status={changeStatus(s.vsLast.volumeKg)} />
          <MetricRow icon="check" tint="var(--viz-3)" value={signed(s.vsLast.sets)} label="Sets" status={changeStatus(s.vsLast.sets)} />
          <MetricRow icon="clock" tint="var(--viz-1)" value={signed(s.vsLast.minutes)} unit=" min" label="Time" status={{ tone: "neutral", label: s.vsLast.minutes === 0 ? "Same" : s.vsLast.minutes > 0 ? "Longer" : "Shorter" }} />
        </MetricRows>
      )}
      <Tint tint="var(--gold)" className="ws-fun"><span className="tn-ico"><Icons.car /></span><span className="small" style={{ color: "var(--text)" }}>{s.fun}</span></Tint>
    </div>
  );
}
