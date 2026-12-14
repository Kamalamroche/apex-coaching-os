import { analyseForm, draftFormReply, firstName, formReport, formReportText, type FormCheck, type FormReport, type PoseFrame } from "@apex/core";
import { FormReportCard, FormStudio, Icons, Label, printFormReport } from "@apex/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { trackVideo } from "../../app/formTrack";

type State =
  | { kind: "idle" }
  | { kind: "tracking"; progress: number }
  | { kind: "done"; frames: PoseFrame[]; aspect: number }
  | { kind: "error"; message: string };

/** Coach: reads the client's video on this device and shows every rep measured, drawn on the video. */
export function FormAnalysisPanel({ check, clientName, coachName = "", onDraft }: { check: FormCheck; clientName: string; coachName?: string; onDraft?: (text: string) => void }) {
  const [s, setS] = useState<State>({ kind: "idle" });
  const [height, setHeight] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const h = Number(height);
  const analysis = useMemo(
    () => (s.kind === "done" ? analyseForm(check.exercise, s.frames, { aspect: s.aspect, heightCm: h >= 120 && h <= 230 ? h : null }) : null),
    [s, check.exercise, h],
  );
  // The report starts from the analysis; once the coach edits it, it stays as they wrote it.
  const [report, setReport] = useState<FormReport | null>(null);
  const [showReport, setShowReport] = useState(false);
  useEffect(() => { setReport(null); }, [analysis?.reps.length, analysis?.exercise]);
  if (!check.url) return null;

  const run = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setS({ kind: "tracking", progress: 0 });
    try {
      const r = await trackVideo(check.url!, (p) => setS({ kind: "tracking", progress: p }), ctrl.signal);
      setS({ kind: "done", frames: r.frames, aspect: r.aspect });
    } catch (e) {
      if ((e as Error).name === "AbortError") return setS({ kind: "idle" });
      setS({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  if (s.kind === "idle" || s.kind === "error") {
    return (
      <div className="stack" style={{ gap: 6 }}>
        <button className="btn ghost block" onClick={() => void run()}><Icons.scan width={16} height={16} /> Analyse form: every rep measured</button>
        {s.kind === "error" && <div className="tiny" style={{ color: "var(--crit)" }}>{s.message}</div>}
      </div>
    );
  }
  if (s.kind === "tracking") {
    return (
      <div className="card flat stack" style={{ gap: 8, padding: 12 }}>
        <div className="row" style={{ justifyContent: "space-between" }}><span className="small">Reading the video on this device…</span><span className="tiny num">{Math.round(s.progress * 100)}%</span></div>
        <div style={{ height: 6, borderRadius: 3, background: "var(--line)", overflow: "hidden" }}><div style={{ width: `${s.progress * 100}%`, height: "100%", background: "var(--data)", transition: "width .2s" }} /></div>
        <button className="btn ghost sm" onClick={() => abort.current?.abort()}>Stop</button>
      </div>
    );
  }
  const a = analysis!;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {a.reps.length === 0 && (
        <div className="card flat small" style={{ padding: 12 }}>
          No full reps found. Best results come from a side-on video with the whole body in view, in good light. {a.tracked < a.total / 2 && `The body was only found in ${a.tracked} of ${a.total} frames.`}
        </div>
      )}
      <FormStudio src={check.url} poses={s.frames} analysis={a} title={check.exercise} />
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label className="row tiny" style={{ gap: 6 }}>
          Client height
          <input className="field" style={{ width: 84, padding: "6px 8px" }} inputMode="numeric" placeholder="170" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} aria-label="Client height in cm" />
          cm
        </label>
        <span className="tiny">For speeds and distances in real units.</span>
      </div>
      {a.reps.length > 0 && (
        showReport ? (
          <FormReportCard
            report={report ?? formReport(a, clientName)}
            onChange={setReport}
            onUse={onDraft ? () => onDraft(formReportText(report ?? formReport(a, clientName))) : undefined}
            onPrint={() => printFormReport(report ?? formReport(a, clientName), coachName)}
          />
        ) : (
          <button className="btn ghost block" onClick={() => setShowReport(true)}><Icons.file width={16} height={16} /> One-page report: 2 strong points, 1 fix, 3 drills</button>
        )
      )}
      {onDraft && a.reps.length > 0 && (
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <button className="btn ghost sm" onClick={() => onDraft(draftFormReply(a, firstName(clientName)))}><Icons.spark width={14} height={14} /> Draft my reply from this</button>
          <Label kind="ai">AI suggestion</Label>
          <span className="tiny">You edit it before it's sent.</span>
        </div>
      )}
    </div>
  );
}
