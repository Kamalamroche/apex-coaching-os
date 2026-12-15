import { WINDOW_PRESETS, coachFoodFrom, coachFoodProblem, daySummary, parseNumber, windowProblem, windowRatio, windowState, type CoachFood, type EatingWindow, type Food, type NutritionTargets } from "@apex/core";
import { Icons, Label, NumberField, Sheet, dashPop } from "@apex/ui";
import { useEffect, useState } from "react";
import { BarcodeScan } from "../client/screens/BarcodeScan";
import { useCoachFoods } from "../data/coachRecipes";
import { useLifestyleStore } from "../data/LifestyleContext";
import { useStore } from "../data/StoreContext";
import { LabelScan } from "./NutritionStyleParts";

/* ───────────── Eating window: coach sets it ───────────── */

/** Coach: the hours a client eats in. Off by default; the client sees a live timer once it's set. */
export function EatingWindowCard({ name, targets, say }: { name: string; targets: NutritionTargets; say: (m: string) => void }) {
  const store = useLifestyleStore();
  const chat = useStore();
  const saved = targets.eatingWindow ?? null;
  const [w, setW] = useState<EatingWindow>(saved ?? WINDOW_PRESETS[2]!.w);
  const [on, setOn] = useState(!!saved);
  useEffect(() => { setW(saved ?? WINDOW_PRESETS[2]!.w); setOn(!!saved); }, [saved?.start, saved?.end]);
  const problem = on ? windowProblem(w) : null;
  const changed = on ? !saved || saved.start !== w.start || saved.end !== w.end : !!saved;
  const save = () => {
    if (problem) return;
    store.setTargets({ ...targets, eatingWindow: on ? w : null });
    chat.sendMessage("coach", on ? `I've set your eating window: ${w.start} to ${w.end}. You'll see a timer on your Nutrition page.` : "I've taken the eating window off. Eat at the times that suit you.");
    say(on ? `Eating window saved · ${name} sees the timer now` : "Eating window off");
  };
  return (
    <section className="card stack ew-card">
      <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Eating window</h3><Label kind="dec">Coach decision</Label></div>
      <div className="small">Set the hours {name} eats in, for time-restricted eating. {name} sees a live timer on Today. Off suits most clients.</div>
      <div className="chips" role="group" aria-label="Eating window">
        <button type="button" className={`chip${!on ? " on" : ""}`} aria-pressed={!on} onClick={() => setOn(false)}>Off</button>
        {WINDOW_PRESETS.map((p) => {
          const pick = on && w.start === p.w.start && w.end === p.w.end;
          return <button key={p.label} type="button" className={`chip${pick ? " on" : ""}`} aria-pressed={pick} onClick={() => { setOn(true); setW(p.w); }}>{p.label} <span className="tiny">· {p.hint}</span></button>;
        })}
      </div>
      {on && (
        <div className="row ew-times" style={{ gap: 10 }}>
          <label className="tiny ew-time">Opens<input type="time" className="field num" value={w.start} onChange={(e) => setW({ ...w, start: e.target.value })} /></label>
          <label className="tiny ew-time">Closes<input type="time" className="field num" value={w.end} onChange={(e) => setW({ ...w, end: e.target.value })} /></label>
          {!problem && <span className="small num ew-ratio">{windowRatio(w)}</span>}
        </div>
      )}
      {problem && <div className="tiny" style={{ color: "var(--warn)" }}>{problem}</div>}
      <button type="button" className="btn act block" disabled={!changed || !!problem} onClick={save}>{on ? "Save eating window" : "Turn the window off"}</button>
    </section>
  );
}

/* ───────────── Eating window: client timer ───────────── */

/** Client: a ring that fills through the eating window (or the fast), with the time until it changes. */
export function WindowTimer({ w, coachName }: { w: EatingWindow; coachName: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const s = windowState(w, now);
  const r = 26, c = 2 * Math.PI * r;
  return (
    <section className={`card ew-timer${s.open ? " open" : ""}`} aria-label={s.line}>
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className="ew-track" />
        <circle cx="32" cy="32" r={r} className="ew-fill" strokeDasharray={c} strokeDashoffset={c * (1 - s.progress)} transform="rotate(-90 32 32)" />
      </svg>
      <div className="grow">
        <div className="h3" style={{ margin: 0 }}>{s.open ? "Eating window open" : "Fasting"}</div>
        <div className="small num">{s.open ? `Closes in ${Math.floor(s.minutesLeft / 60)} h ${s.minutesLeft % 60} min` : `Opens in ${Math.floor(s.minutesLeft / 60)} h ${s.minutesLeft % 60} min`}</div>
        <div className="tiny">{coachName}'s window: {w.start} to {w.end} · {windowRatio(w)}</div>
      </div>
    </section>
  );
}

/* ───────────── Coach foods ───────────── */

const blank = () => ({ name: "", grams: "", kcal: "", p: "", c: "", f: "" });

/** Coach: foods your clients eat a lot (gym café, your own snacks). They show first in your clients' food search. */
export function CoachFoodsCard({ say }: { say: (m: string) => void }) {
  const { foods, api, reload } = useCoachFoods();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [uid, setUid] = useState<string | null>(null);
  const [scan, setScan] = useState<"barcode" | "label" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const num = (v: string) => parseNumber(v) ?? NaN;
  const draft = { name: form.name, kcal: num(form.kcal), protein: num(form.p), carbs: num(form.c), fat: num(form.f), ...(form.grams ? { grams: num(form.grams) } : {}) };
  const problem = coachFoodProblem(draft);
  const fill = (f: Food) => { setForm({ name: f.name.replace(/,\s*\d+\s*(g|ml)$/, ""), grams: f.grams ? String(f.grams) : "", kcal: String(f.kcal), p: String(f.protein), c: String(f.carbs), f: String(f.fat) }); setScan(null); setOpen(true); };
  const edit = (f: CoachFood) => { setUid(f.uid); fill(f); };
  const save = async () => {
    if (!api || problem) return;
    const id = uid ?? crypto.randomUUID();
    const food: CoachFood = { ...coachFoodFrom({ id: 0, ...draft, name: draft.name.trim() }, id) };
    try { await api.saveFood(food); setForm(blank()); setUid(null); setOpen(false); setErr(null); reload(); say(`${food.name} saved · your clients can log it now`); }
    catch (e) { setErr(e instanceof Error && /needs-update/.test(e.message) ? "Your foods need the latest database update first." : e instanceof Error ? e.message : String(e)); }
  };
  if (!api) return null;
  return (
    <section className="card stack cf-card">
      <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Your foods</h3><span className="tiny num">{foods.length}</span></div>
      <div className="small">Foods your clients eat a lot, like your gym café or your own snacks. They show first when your clients search, marked as yours.</div>
      {foods.length > 0 && (
        <div className="card flat list">
          {foods.map((f) => (
            <div key={f.uid} className="li">
              <button type="button" className="grow cf-open" onClick={() => edit(f)}><div className="h3">{f.name}</div><div className="tiny num">{f.grams ? `${f.grams} g · ` : ""}{f.kcal} kcal · P {f.protein} · C {f.carbs} · F {f.fat}</div></button>
              <button type="button" className="iconbtn" aria-label={`Delete ${f.name}`} onClick={() => void api.removeFood(f.uid).then(() => { reload(); say(`${f.name} deleted`); })}><Icons.trash width={15} height={15} /></button>
            </div>
          ))}
        </div>
      )}
      {!open ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn sm act" onClick={() => { setUid(null); setForm(blank()); setOpen(true); }}><Icons.plus width={14} height={14} /> Add a food</button>
          <button type="button" className="btn sm ghost" onClick={() => setScan("barcode")}><Icons.scan width={14} height={14} /> Scan a barcode</button>
          <button type="button" className="btn sm ghost" onClick={() => setScan("label")}><Icons.file width={14} height={14} /> Read a label</button>
        </div>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <input className="field" maxLength={70} placeholder="Name, e.g. Protein balls, 2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Food name" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(78px,1fr))", gap: 8 }}>
            <NumberField id="cf-g" label="Portion" unit="g" value={form.grams} onChange={(v) => setForm({ ...form, grams: v })} />
            <NumberField id="cf-k" label="Calories" unit="kcal" value={form.kcal} onChange={(v) => setForm({ ...form, kcal: v })} />
            <NumberField id="cf-p" label="Protein" unit="g" value={form.p} onChange={(v) => setForm({ ...form, p: v })} />
            <NumberField id="cf-c" label="Carbs" unit="g" value={form.c} onChange={(v) => setForm({ ...form, c: v })} />
            <NumberField id="cf-f" label="Fat" unit="g" value={form.f} onChange={(v) => setForm({ ...form, f: v })} />
          </div>
          {form.name && problem && <div className="tiny" style={{ color: "var(--warn)" }}>{problem}</div>}
          {err && <div className="tiny" style={{ color: "var(--warn)" }}>{err}</div>}
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn act grow" disabled={!!problem} onClick={() => void save()}>{uid ? "Save changes" : "Save food"}</button>
            <button type="button" className="btn ghost" onClick={() => { setOpen(false); setUid(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {scan === "barcode" && <BarcodeScan onFound={fill} onQuickAdd={() => { setScan(null); setOpen(true); }} onClose={() => setScan(null)} />}
      {scan === "label" && <Sheet label="Read a label" onClose={() => setScan(null)}><LabelScan onFound={fill} onClose={() => setScan(null)} /></Sheet>}
    </section>
  );
}

/* ───────────── Finish my day ───────────── */

const CLOSED_KEY = "apex.closedDays";
const readClosed = (): string[] => { try { return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]") as string[]; } catch { return []; } };

/** Client: close the day and see how it went against the coach's targets. */
export function FinishDay({ food, day, targets, streak, coachName, dash }: { food: { day: string; kcal: number; proteinG: number }[]; day: string; targets: { kcal: number; proteinG: number } | null; streak: number; coachName: string; dash: boolean }) {
  const [closed, setClosed] = useState(() => readClosed().includes(day));
  useEffect(() => setClosed(readClosed().includes(day)), [day]);
  const s = daySummary(food, day, targets);
  if (!s.foods) return null;
  const finish = () => {
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify([...readClosed().filter((d) => d !== day), day].slice(-60))); } catch { /* this visit only */ }
    setClosed(true);
    if (dash) dashPop(s.band === "on" || s.proteinHit ? "cheer" : "meal", s.band === "on" ? "Day done, right on target." : "Day done. Logging it all is the win.");
  };
  if (!closed) {
    return <button type="button" className="btn sec block fd-btn" onClick={finish}><Icons.check width={16} height={16} /> Finish my day</button>;
  }
  return (
    <section className={`card fd-card fd-${s.band}`} aria-label="Your day">
      <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Day finished</h3><Label kind="data">Data</Label></div>
      <p className="small" style={{ margin: 0 }}>{s.line}</p>
      <div className="fd-stats">
        <div><b className="num">{s.kcal.toLocaleString("en-GB")}</b><span className="tiny">kcal</span></div>
        <div><b className="num">{s.proteinG}</b><span className="tiny">Protein g</span></div>
        <div><b className="num">{s.foods}</b><span className="tiny">Foods</span></div>
        <div><b className="num">{streak}</b><span className="tiny">Day streak</span></div>
      </div>
      <div className="tiny">{coachName} sees your full log. Add anything you forgot and it still counts.</div>
    </section>
  );
}
