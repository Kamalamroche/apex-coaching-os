import { workoutFeedback, type SessionLog } from "@apex/core";
import { Icons, Label } from "@apex/ui";
import { useMemo, useState } from "react";
import { useStore } from "../../data/StoreContext";

/** Under a finished session in the Brief: pick a reply written from what was logged, edit it if you like, send. */
export function QuickFeedback({ log, first, say }: { log: SessionLog; first: string; say: (m: string) => void }) {
  const store = useStore();
  const options = useMemo(() => workoutFeedback(log, first), [log, first]);
  const [pick, setPick] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <div className="qf qf-sent tiny"><Icons.check width={13} height={13} /> Feedback sent to {first}</div>;
  const choose = (i: number) => { setPick(i); setText(options[i]!.text); };
  const send = () => {
    const t = text.trim();
    if (!t) return;
    store.sendMessage("coach", t);
    setSent(true);
    say(`Feedback sent to ${first}`);
  };
  return (
    <div className="qf">
      <div className="row" style={{ gap: 8, alignItems: "center" }}><span className="tiny grow qf-head">Reply in one tap</span><Label kind="ai">AI suggestion</Label></div>
      <div className="chips" role="group" aria-label="Feedback">
        {options.map((o, i) => <button key={o.kind} type="button" className={`chip ${pick === i ? "on" : ""}`} aria-pressed={pick === i} onClick={() => choose(i)}>{o.label}</button>)}
      </div>
      {pick !== null && (
        <div className="stack" style={{ gap: 8 }}>
          <textarea className="field" rows={3} maxLength={600} value={text} aria-label={`Message to ${first}`} onChange={(e) => setText(e.target.value)} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn act sm" disabled={!text.trim()} onClick={send}><Icons.send width={14} height={14} /> Send to {first}</button>
            <button className="btn ghost sm" onClick={() => setPick(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
