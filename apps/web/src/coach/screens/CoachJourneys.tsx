import {
  JOURNEY_DAYS_MAX, JOURNEY_MESSAGE_MAX, JOURNEY_PLACEHOLDERS, JOURNEYS_MAX, TASK_NOTE_MAX, TASK_TITLE_MAX, fillJourneyText, firstName, journeyProblem, journeyProgress, journeySummary,
  localDate, nextStep, shortDate, sortSteps, starterJourney, type Journey, type JourneyRun, type JourneyStep,
} from "@apex/core";
import { AreaHeader, BackLink, Label } from "@apex/ui";
import { useEffect, useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { useCoaching } from "../../data/coaching";

const newId = () => crypto.randomUUID();

/** Coach: plan a client's first weeks once (messages and tasks by day), then put clients on it. */
export function CoachJourneys({ clients, onBack, say }: { clients: { id: string; name: string }[]; onBack: () => void; say: (m: string) => void }) {
  const api = useCoaching();
  const [data, setData] = useState<{ journeys: Journey[]; runs: JourneyRun[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<Journey | null>(null);
  const reload = () => api?.journeys.list().then(setData, (e: Error) => setErr(e.message));
  useEffect(() => { void reload(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  const head = (
    <>
      <BackLink onClick={edit ? () => setEdit(null) : onBack}>{edit ? "Journeys" : "Messages"}</BackLink>
      <AreaHeader icon="route" eyebrow="Messages" title={edit ? edit.name || "New journey" : "Client journeys"} small />
      <div>{!edit && <p className="sub" style={{ margin: 0 }}>Plan a client's first weeks once: a welcome on day 1, a task on day 2, a nudge on day 7. Every client you put on it gets each step on its day, from you, in your words.</p>}</div>
    </>
  );
  if (!api) return <>{head}<div className="card small">Journeys aren't available here.</div></>;
  if (err) return <>{head}<div className="card small">{err}</div></>;
  if (!data) return <>{head}<div className="card small">Loading…</div></>;
  if (edit) return <>{head}<JourneyEditor journey={edit} runs={data.runs.filter((r) => r.journeyId === edit.id)} clients={clients} isNew={!data.journeys.some((j) => j.id === edit.id)} onSaved={async () => { await reload(); }} onDeleted={async () => { setEdit(null); await reload(); }} say={say} /></>;

  const today = localDate(new Date());
  return (
    <>
      {head}
      {data.journeys.length === 0 && <div className="card small">No journeys yet. Start from the ready-made first fortnight and change anything you like.</div>}
      {data.journeys.map((j) => {
        const on = data.runs.filter((r) => r.journeyId === j.id);
        return (
          <button key={j.id} className="card li jr-card" onClick={() => setEdit(j)}>
            <div className="grow">
              <div className="row" style={{ gap: 8 }}><span className="h2">{j.name}</span>{j.on ? <Label kind="dec">On</Label> : <span className="tiny">Off</span>}</div>
              <div className="small">{journeySummary(j)}{j.autoNew ? " · every new client" : ""}</div>
              <div className="tiny">{on.length ? `${on.length} client${on.length === 1 ? "" : "s"} on it · ${on.filter((r) => journeyProgress(j, r, today) !== "Finished").length} in progress` : "Nobody on it yet"}</div>
            </div>
            <span className="tiny">›</span>
          </button>
        );
      })}
      {data.journeys.length < JOURNEYS_MAX && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn act" onClick={() => setEdit({ ...starterJourney(newId()) })}>Start from the first fortnight</button>
          <button className="btn ghost" onClick={() => setEdit({ id: newId(), name: "", on: false, autoNew: false, steps: [{ id: newId(), day: 1, kind: "message", text: "", note: "", dueInDays: null }] })}>Blank journey</button>
        </div>
      )}
      <div className="tiny">{api.live ? "Steps go out from 8 am, within the hour they're due. Each goes once." : "In the demo nothing is really sent."}</div>
    </>
  );
}

function JourneyEditor({ journey, runs, clients, isNew, onSaved, onDeleted, say }: { journey: Journey; runs: JourneyRun[]; clients: { id: string; name: string }[]; isNew: boolean; onSaved: () => Promise<void>; onDeleted: () => Promise<void>; say: (m: string) => void }) {
  const api = useCoaching()!;
  const { coachName, clientName } = useAppInfo();
  const [j, setJ] = useState<Journey>(journey);
  const [saved, setSaved] = useState(isNew ? null : JSON.stringify(journey));
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState(runs);
  const problem = journeyProblem(j);
  const changed = JSON.stringify(j) !== saved;
  const sample = firstName(clientName) || "Priya";
  const coach = firstName(coachName) || "Kamal";
  const today = localDate(new Date());
  const setStep = (id: string, patch: Partial<JourneyStep>) => setJ({ ...j, steps: j.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const save = async (next = j) => {
    setBusy(true);
    try {
      const clean = { ...next, steps: sortSteps(next.steps) };
      await api.journeys.save(clean);
      setJ(clean);
      setSaved(JSON.stringify(clean));
      await onSaved();
      say(clean.on ? "Saved · journey on" : "Saved · switch it on when you're ready");
    } catch (e) {
      say(e instanceof Error ? e.message : "Couldn't save");
    }
    setBusy(false);
  };
  const putOn = async (clientId: string, on: boolean) => {
    try {
      if (saved === null) { say("Save the journey first"); return; }
      if (on) await api.journeys.start(clientId, j.id, today);
      else await api.journeys.stop(clientId, j.id);
      setMine(on ? [...mine.filter((r) => r.clientId !== clientId), { journeyId: j.id, clientId, startedOn: today, sent: [] }] : mine.filter((r) => r.clientId !== clientId));
      say(on ? "On the journey from today" : "Taken off the journey");
    } catch (e) {
      say(e instanceof Error ? e.message : "Couldn't change that");
    }
  };
  const lastDay = Math.max(1, ...j.steps.map((s) => s.day));

  return (
    <>
      <section className="card stack">
        <input className="field" aria-label="Journey name" placeholder="Journey name, e.g. First two weeks" maxLength={60} value={j.name} onChange={(e) => setJ({ ...j, name: e.target.value })} />
        <label className="row" style={{ cursor: "pointer", gap: 12 }}>
          <div className="grow"><div className="h3">Journey on</div><div className="tiny">Off keeps the plan and sends nothing.</div></div>
          <input type="checkbox" role="switch" aria-label="Journey on" checked={j.on} onChange={(e) => setJ({ ...j, on: e.target.checked })} style={{ width: 22, height: 22, accentColor: "var(--act)" }} />
        </label>
        <label className="row" style={{ cursor: "pointer", gap: 12 }}>
          <div className="grow"><div className="h3">Every new client</div><div className="tiny">Anyone who joins from now on starts it on the day they join.</div></div>
          <input type="checkbox" role="switch" aria-label="Every new client" checked={j.autoNew} onChange={(e) => setJ({ ...j, autoNew: e.target.checked })} style={{ width: 22, height: 22, accentColor: "var(--act)" }} />
        </label>
      </section>

      <section className="stack jr-steps" aria-label="Steps">
        {sortSteps(j.steps).map((s) => (
          <div key={s.id} className="card stack jr-step">
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <label className="row" style={{ gap: 6 }}><span className="tiny">Day</span>
                <input className="field num" type="number" inputMode="numeric" min={1} max={JOURNEY_DAYS_MAX} style={{ width: 72 }} aria-label="Day" value={s.day} onChange={(e) => setStep(s.id, { day: Math.max(1, Math.min(JOURNEY_DAYS_MAX, Math.round(Number(e.target.value) || 1))) })} />
              </label>
              <div className="chips grow" role="radiogroup" aria-label="Step type">
                {(["message", "task"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={s.kind === k} className={`chip ${s.kind === k ? "on" : ""}`} onClick={() => setStep(s.id, { kind: k, dueInDays: k === "task" ? s.dueInDays ?? 2 : null })}>{k === "message" ? "Message" : "Task"}</button>)}
              </div>
              <button className="iconbtn" aria-label="Remove step" onClick={() => setJ({ ...j, steps: j.steps.filter((x) => x.id !== s.id) })}>×</button>
            </div>
            {s.kind === "message" ? (
              <textarea className="field" rows={3} maxLength={JOURNEY_MESSAGE_MAX} aria-label={`Day ${s.day} message`} placeholder="What you'd say, e.g. Welcome {first_name}!" value={s.text} onChange={(e) => setStep(s.id, { text: e.target.value })} />
            ) : (
              <>
                <input className="field" maxLength={TASK_TITLE_MAX} aria-label={`Day ${s.day} task`} placeholder="Task, e.g. Send your starting photos" value={s.text} onChange={(e) => setStep(s.id, { text: e.target.value })} />
                <input className="field" maxLength={TASK_NOTE_MAX} aria-label="Task note" placeholder="A short note (optional)" value={s.note} onChange={(e) => setStep(s.id, { note: e.target.value })} />
                <label className="row" style={{ gap: 6 }}><span className="tiny">Due</span>
                  <select className="field" style={{ width: "auto" }} aria-label="Due" value={s.dueInDays ?? ""} onChange={(e) => setStep(s.id, { dueInDays: e.target.value === "" ? null : Number(e.target.value) })}>
                    <option value="">No date</option>{[0, 1, 2, 3, 5, 7, 14].map((d) => <option key={d} value={d}>{d === 0 ? "Same day" : `${d} day${d === 1 ? "" : "s"} later`}</option>)}
                  </select>
                </label>
              </>
            )}
            {s.text.trim() && <div className="tiny jr-preview">{sample} {s.kind === "message" ? "reads" : "gets the task"}: “{fillJourneyText(s.text, { firstName: sample, coach })}”</div>}
          </div>
        ))}
        <button className="btn ghost block" onClick={() => setJ({ ...j, steps: [...j.steps, { id: newId(), day: Math.min(JOURNEY_DAYS_MAX, lastDay + 1), kind: "message", text: "", note: "", dueInDays: null }] })}>+ Add a step</button>
        <div className="tiny">You can use {JOURNEY_PLACEHOLDERS.map((p, i) => <span key={p.key}>{i ? " and " : ""}<span className="num">{p.key}</span> ({p.meaning})</span>)}.</div>
      </section>

      {problem && <div className="tiny" style={{ color: "var(--warn)" }}>{problem}</div>}
      <button className="btn act block" style={{ minHeight: 52 }} disabled={!!problem || !changed || busy} onClick={() => void save()}>{busy ? "Saving…" : changed ? "Save" : "Saved"}</button>

      {saved !== null && (
        <section>
          <div className="sect"><h2 className="h2">Clients on it</h2><Label kind="data">Data</Label></div>
          <div className="card flat list">
            {clients.length === 0 && <div className="li small">No clients yet.</div>}
            {clients.map((c) => {
              const run = mine.find((r) => r.clientId === c.id);
              const next = run ? nextStep(j, run) : null;
              return (
                <div key={c.id} className="li">
                  <div className="grow"><div className="h3">{c.name}</div>
                    <div className="tiny">{run ? `${journeyProgress(j, run, today)}${next ? ` · next: day ${next.step.day}, ${shortDate(`${next.on}T12:00:00`)}` : ""}` : "Not on it"}</div></div>
                  <button className={`btn ${run ? "ghost" : "act"}`} onClick={() => void putOn(c.id, !run)}>{run ? "Take off" : "Start today"}</button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {!isNew && <button className="btn ghost block" onClick={() => { if (confirm(`Delete “${j.name}”? Clients on it stop getting its steps.`)) void api.journeys.remove(j.id).then(onDeleted, (e: Error) => say(e.message)); }}>Delete journey</button>}
    </>
  );
}
