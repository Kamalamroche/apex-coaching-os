import { ADJUSTMENTS, COMMAND_EXAMPLES, applyWorkoutCommand, parseWorkoutCommand, diffWorkouts, exerciseById, formatRest, type Adjustment, type Workout } from "@apex/core";
import { Label, Sheet, useUnits } from "@apex/ui";
import { useState } from "react";

interface Props {
  workout: Workout;
  onClose: () => void;
  onApply: (next: Workout, message: string) => void;
}

/** AI proposals shown as a diff. Nothing changes until the coach accepts. */
export function AiAdjust({ workout, onClose, onApply }: Props) {
  const u = useUnits();
  const [preset, setPreset] = useState<Adjustment | null>(ADJUSTMENTS[0] ?? null);
  const [said, setSaid] = useState("");
  // "Progress it": the coach's own words, read into changes for the whole workout.
  const cmd = said.trim() ? parseWorkoutCommand(said) : null;
  const typed: Adjustment | null = cmd && cmd.ops.length
    ? { id: "progress", title: "Your change", note: cmd.summary.join(" · "), apply: (w) => applyWorkoutCommand(w, cmd) }
    : null;
  const picked = said.trim() ? typed : preset;
  const setPicked = (a: Adjustment) => { setSaid(""); setPreset(a); };
  const next = picked?.apply(workout);
  const reasons = picked?.reasons?.(workout) ?? {};
  return (
    <Sheet onClose={onClose} label="Adjust this workout">
      <div className="row"><Label kind="ai">AI suggestion</Label><span className="tiny">You review every change before it applies</span></div>
      <h2 className="h2">Adjust this workout</h2>
      <label className="stack" style={{ gap: 6 }}>
        <span className="tiny">Type a change for the whole workout</span>
        <input className="field" value={said} onChange={(e) => setSaid(e.target.value)} placeholder="Increase sets by 1, reps by 2" aria-label="Type a change for the whole workout" enterKeyHint="done" />
      </label>
      {!said.trim() && <div className="chips" role="group" aria-label="Examples">
        {COMMAND_EXAMPLES.map((x) => <button key={x} type="button" className="chip" onClick={() => setSaid(x)}>{x}</button>)}
      </div>}
      {cmd && cmd.unknown.length > 0 && <div className="tiny" style={{ color: "var(--warn)" }}>Not understood: “{cmd.unknown.join("”, “")}”. Try words like sets, reps, kg, %, rest or RPE.</div>}
      <span className="tiny">Or pick one</span>
      <div className="chips">
        {ADJUSTMENTS.map((a) => <button key={a.id} className={`chip ${!said.trim() && preset?.id === a.id ? "on" : ""}`} onClick={() => setPicked(a)}>{a.title}</button>)}
      </div>
      {!picked || !next ? (
        <p className="small" style={{ margin: 0 }}>{said.trim() ? "Type a change such as “add 2.5 kg to everything” to see it here." : "Pick an adjustment to see the proposed changes."}</p>
      ) : (
        <>
          <p className="small" style={{ margin: 0 }}>{picked.note}</p>
          <div className="card flat list">
            {diffWorkouts(workout, next).map((change) =>
              change.kind === "removed" ? (
                <div key={change.before.key} className="li">
                  <span className="label l-crit">Removed</span>
                  <span className="small" style={{ textDecoration: "line-through" }}>{exerciseById(change.before.exerciseId).name}</span>
                </div>
              ) : (
                <div key={change.before.key} className="li">
                  <span className={`label ${change.kind === "changed" ? "l-ai" : "l-data"}`}>{change.kind === "changed" ? "Changed" : "Same"}</span>
                  <div className="grow small">
                    <b style={{ color: "var(--text)" }}>{exerciseById(change.after.exerciseId).name}</b>{" "}
                    <span className="num">{change.after.sets}×{change.after.reps}{change.after.kg ? ` · ${u.fw(change.after.kg)}` : ""} · RPE {change.after.rpe} · {formatRest(change.after.restSeconds)}</span>
                    {reasons[change.before.key] && <div className="tiny" style={{ marginTop: 3 }}>{reasons[change.before.key]}</div>}
                  </div>
                </div>
              ),
            )}
          </div>
          <div className="row">
            <button className="btn ghost" style={{ flex: 1 }} onClick={onClose}>Reject</button>
            <button className="btn act" style={{ flex: 2 }} onClick={() => onApply(next, `${picked.title} applied · logged as your decision`)}>Accept changes</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
