import { MEALS, MEAL_NOTE_QUICK, addDays, mealNoteProblem, notesOn, type FoodEntry, type Meal } from "@apex/core";
import { Icons, Tint } from "@apex/ui";
import { useState } from "react";
import { useLifestyle, useLifestyleStore } from "../data/LifestyleContext";
import { MealPhoto } from "./NutritionStyleParts";

/* Coach comments on meals. The coach writes them on the client's food log; the client sees them on the meal. */

const mealLabel = (m: Meal) => MEALS.find((x) => x.key === m)?.label ?? m;
const dayShort = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });

/** Client: the coach's notes on one meal, shown under it. */
export function ClientMealNotes({ day, meal, coachName }: { day: string; meal: Meal; coachName: string }) {
  const s = useLifestyle();
  const list = s.mealNotesReady ? notesOn(s.mealNotes, day, meal) : [];
  if (!list.length) return null;
  return (
    <>
      {list.map((n) => (
        <div key={n.id} className="li meal-note">
          <span className="meal-note-ic" aria-hidden="true"><Icons.chat width={14} height={14} /></span>
          <div className="grow"><span className="tiny meal-note-by">{coachName}</span><div className="small">{n.body}</div></div>
        </div>
      ))}
    </>
  );
}

/** Coach: the client's food for a day, meal by meal, with a note on any meal in a tap or two. */
export function CoachMealLog({ name, today }: { name: string; today: string }) {
  const s = useLifestyle();
  const store = useLifestyleStore();
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState<Meal | null>(null);
  const [text, setText] = useState("");
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const food = s.food.filter((f) => f.day === day);
  const problem = mealNoteProblem(text);
  const send = (meal: Meal, body: string) => {
    if (mealNoteProblem(body)) return;
    store.addMealNote({ id: crypto.randomUUID(), day, meal, body: body.trim(), createdAt: new Date().toISOString() });
    setText(""); setOpen(null);
  };
  return (
    <Tint as="section" tint="var(--viz-2)" className="stack coach-meals" aria-label={`${name}'s food log`}>
      <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.food /></span><h3 className="h3">Food log</h3><span className="tiny">Tap a meal to comment</span></div>
      <div className="chips cm-days" role="tablist" aria-label="Day">
        {days.map((d) => {
          const n = s.food.filter((f) => f.day === d).length;
          return <button key={d} role="tab" aria-selected={d === day} className={`chip ${d === day ? "on" : ""}`} onClick={() => { setDay(d); setOpen(null); }}>{d === today ? "Today" : dayShort(d)}{n ? <span className="num cm-n">{n}</span> : null}</button>;
        })}
      </div>
      {!food.length && <div className="small">{name} didn't log anything {day === today ? "today yet" : "that day"}.</div>}
      {MEALS.map((m) => {
        const items: FoodEntry[] = food.filter((f) => f.meal === m.key);
        const notes = s.mealNotesReady ? notesOn(s.mealNotes, day, m.key) : [];
        if (!items.length && !notes.length) return null;
        const kcal = items.reduce((a, f) => a + f.kcal, 0);
        const p = items.reduce((a, f) => a + f.proteinG, 0);
        return (
          <div key={m.key} className="cm-meal">
            <div className="cm-head">
              <b>{mealLabel(m.key)}</b>
              <span className="tiny num">{kcal ? `${Math.round(kcal)} kcal · P ${Math.round(p)}` : ""}</span>
              {s.mealNotesReady && <button type="button" className={`btn sm ${open === m.key ? "act" : "ghost"}`} aria-expanded={open === m.key} onClick={() => { setOpen(open === m.key ? null : m.key); setText(""); }}><Icons.chat width={14} height={14} /> Comment</button>}
            </div>
            <div className="card flat list">
              {items.map((f) => (
                <div key={f.id} className="li">{f.photo && <MealPhoto photo={f.photo} alt={`${mealLabel(f.meal)} photo`} className="mp-thumb" />}<div className="grow"><div className="h3">{f.name}</div><div className="tiny num">P {f.proteinG} · C {f.carbsG} · F {f.fatG}</div></div><span className="num small">{Math.round(f.kcal)}</span></div>
              ))}
              {notes.map((n) => (
                <div key={n.id} className="li meal-note">
                  <span className="meal-note-ic" aria-hidden="true"><Icons.chat width={14} height={14} /></span>
                  <div className="grow"><span className="tiny meal-note-by">You</span><div className="small">{n.body}</div></div>
                  <button className="iconbtn" aria-label="Take this comment back" onClick={() => store.removeMealNote(n.id)}><Icons.close width={14} height={14} /></button>
                </div>
              ))}
            </div>
            {open === m.key && (
              <div className="stack cm-write" style={{ gap: 8 }}>
                <div className="chips">{MEAL_NOTE_QUICK.map((q) => <button key={q} type="button" className="chip" onClick={() => send(m.key, q)}>{q}</button>)}</div>
                <div className="row" style={{ gap: 8 }}>
                  <input className="field" style={{ flex: 1 }} autoFocus maxLength={300} placeholder={`A word for ${name} about ${mealLabel(m.key).toLowerCase()}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(m.key, text)} />
                  <button className="btn sm act" disabled={!!problem} onClick={() => send(m.key, text)}>Send</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {!s.mealNotesReady && <div className="tiny">Comments on meals need the latest database update: supabase/migrations/20261211090000_meal_notes.sql.</div>}
    </Tint>
  );
}
