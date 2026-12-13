import { SUPPLEMENT_STARTERS, SUPPLEMENT_TIMES, SUPPLEMENTS_MAX, dashWin, isTaken, supplementAdherence, supplementParts, supplementProblem, supplementTimeLabel, supplementsDue, supplementPhoto, takenOn, type Supplement, type SupplementTime } from "@apex/core";
import { Icons, Label, dashPop } from "@apex/ui";
import { useState } from "react";
import { useLifestyle, useLifestyleStore } from "../data/LifestyleContext";

/* Supplements. The coach writes the plan, the client ticks it off. Clients can't add their own:
   anything else they take, they tell the coach in chat. */

/** Client, on Nutrition → Today: the day's supplements, grouped into morning, training and evening, one tap to tick. */
export function ClientSupplements({ day, training, coachName, dash }: { day: string; training: boolean | null; coachName: string; dash: boolean }) {
  const s = useLifestyle();
  const store = useLifestyleStore();
  if (!s.supplementsReady || !s.supplements.length) return null;
  const due = supplementsDue(s.supplements, training);
  if (!due.length) return null;
  const { taken } = takenOn(due, s.supplementTicks, day);
  const tick = (id: string) => {
    const on = !isTaken(s.supplementTicks, id, day);
    store.setSupplementTaken(id, day, on);
    if (on && dash && taken + 1 === due.length) { const w = dashWin("supplements"); dashPop(w.clip, w.line); }
  };
  return (
    <section className="card sup" aria-label="Supplements">
      <div className="sup-head">
        <div><h2 className="h2" style={{ margin: 0 }}>Supplements</h2><div className="tiny">From {coachName}{training === false && s.supplements.some((x) => x.trainingOnly) ? " · rest day, so training ones are off" : ""}</div></div>
        <div className="sup-count" aria-label={`${taken} of ${due.length} taken`}><b>{taken}</b><span className="tiny">/ {due.length}</span></div>
      </div>
      <div className="sup-bar" aria-hidden="true"><i style={{ width: `${(taken / due.length) * 100}%` }} /></div>
      {supplementParts(due).map((p) => (
        <div key={p.part} className="sup-part">
          <span className="tiny">{p.part}</span>
          {p.items.map((x) => {
            const on = isTaken(s.supplementTicks, x.id, day);
            return (
              <button key={x.id} type="button" className={`sup-item${on ? " on" : ""}`} aria-pressed={on} onClick={() => tick(x.id)}>
                <span className="sup-tick"><Icons.check width={15} height={15} /></span>
                <img className="sup-pic" src={supplementPhoto(x.name)} alt="" loading="lazy" />
                <span className="grow"><span className="h3">{x.name}</span><span className="tiny">{supplementTimeLabel(x.when)}{x.note ? ` · ${x.note}` : ""}</span></span>
                <span className="sup-dose">{x.dose}</span>
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}

const blank = (): Supplement => ({ id: crypto.randomUUID(), name: "", dose: "", when: "breakfast" });

/** Coach, on the client's Nutrition: write the supplement plan and see how often it's taken. */
export function CoachSupplements({ name, days, say }: { name: string; days: string[]; say: (m: string) => void }) {
  const s = useLifestyle();
  const store = useLifestyleStore();
  const [edit, setEdit] = useState<Supplement | null>(null);
  if (!s.supplementsReady) return <section className="card small" aria-label="Supplements">Supplements need the latest database update. Run supabase/migrations/20261210090000_supplements.sql in the Supabase SQL Editor.</section>;
  const plan = s.supplements;
  const a = supplementAdherence(plan, s.supplementTicks, days);
  const problem = edit ? supplementProblem(edit) : null;
  const save = () => {
    if (!edit || problem) return;
    const next = plan.some((x) => x.id === edit.id) ? plan.map((x) => (x.id === edit.id ? edit : x)) : [...plan, edit];
    store.setSupplements(next);
    say(`Saved · ${name} sees it on their Nutrition page`);
    setEdit(null);
  };
  const remove = (id: string) => { store.setSupplements(plan.filter((x) => x.id !== id)); say("Removed from the plan"); setEdit(null); };
  const unused = SUPPLEMENT_STARTERS.filter((x) => !plan.some((p) => p.name.toLowerCase() === x.name.toLowerCase()));
  return (
    <section className="card stack sup-edit" aria-label="Supplements">
      <div className="sect" style={{ marginBottom: 0 }}>
        <h2 className="h2">Supplements</h2>
        {a.pct !== null && <span className="row" style={{ gap: 6 }}><Label kind="data">Data</Label><span className="tiny num">{a.pct}% taken this week</span></span>}
      </div>
      {plan.length === 0 && !edit && <div className="small">Nothing yet. Add what you want {name} to take and when. They tick each one off and you see how often they do.</div>}
      {plan.length > 0 && (
        <div className="card flat list">
          {SUPPLEMENT_TIMES.flatMap((t) => plan.filter((x) => x.when === t.key)).map((x) => (
            <button key={x.id} type="button" className="li" onClick={() => setEdit({ ...x })} aria-label={`Change ${x.name}`}>
              <img className="sup-pic" src={supplementPhoto(x.name)} alt="" loading="lazy" />
              <div className="grow"><div className="h3">{x.name}</div><div className="tiny">{supplementTimeLabel(x.when)}{x.trainingOnly ? " · training days" : ""}{x.note ? ` · ${x.note}` : ""}</div></div>
              <span className="sup-dose">{x.dose}</span>
            </button>
          ))}
        </div>
      )}
      {edit ? (
        <div className="stack" style={{ gap: 10 }}>
          <div className="sup-form">
            <label className="tiny full" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Name<input className="field" maxLength={60} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Creatine monohydrate" /></label>
            <label className="tiny" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Dose<input className="field" maxLength={30} value={edit.dose} onChange={(e) => setEdit({ ...edit, dose: e.target.value })} placeholder="5 g" /></label>
            <label className="tiny" style={{ display: "flex", flexDirection: "column", gap: 4 }}>When
              <select className="field" value={edit.when} onChange={(e) => setEdit({ ...edit, when: e.target.value as SupplementTime })}>
                {SUPPLEMENT_TIMES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
            <label className="tiny full" style={{ display: "flex", flexDirection: "column", gap: 4 }}>Note · optional<input className="field" maxLength={80} value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="With food" /></label>
            <label className="small full row" style={{ gap: 8 }}><input type="checkbox" checked={!!edit.trainingOnly} onChange={(e) => setEdit({ ...edit, trainingOnly: e.target.checked || undefined })} /> Training days only</label>
          </div>
          {problem && edit.name.trim() && <div className="tiny" style={{ color: "var(--warn)" }}>{problem}</div>}
          <div className="row" style={{ gap: 8 }}>
            {plan.some((x) => x.id === edit.id) && <button className="btn sm ghost" onClick={() => remove(edit.id)}>Remove</button>}
            <button className="btn sm ghost" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn sm act" style={{ flex: 1 }} disabled={!!problem} onClick={save}>Save</button>
          </div>
        </div>
      ) : plan.length < SUPPLEMENTS_MAX && (
        <>
          {unused.length > 0 && <div className="sup-starters" role="group" aria-label="Common supplements">
            {unused.slice(0, 8).map((x) => <button key={x.name} type="button" className="chip" onClick={() => setEdit({ ...x, id: crypto.randomUUID() })}><img className="sup-chip-pic" src={supplementPhoto(x.name)} alt="" loading="lazy" />{x.name}<Icons.plus width={12} height={12} /></button>)}
          </div>}
          <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setEdit(blank())}>+ Add another supplement</button>
        </>
      )}
      <div className="tiny">Typical label doses to start from: check them against the product and {name}'s health answers.</div>
    </section>
  );
}
