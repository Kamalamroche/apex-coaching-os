import type { ReactNode } from "react";
import { DashClip } from "./dash";
import { CountUp } from "./motion";

/* Nutrition → Today, top card (9 Dec 2026): Dash in the grey studio reacts to the day's food,
   then the day in one big number and three slim macro bars. Light, in the website look. */

export interface FuelMacro { label: string; value: number; target: number; colour: string }

export function FuelHero({ kicker, pills, clip, photo, line, eaten, goal, macros, note, children }: {
  kicker: string;
  pills?: ReactNode;
  clip: string;
  /** A food photo instead of Dash, for clients whose coach switched Dash off. */
  photo?: string;
  line: string;
  /** Calories eaten and the goal; goal null hides the numbers block's goal parts. */
  eaten: number | null;
  goal: number | null;
  macros?: FuelMacro[];
  note?: ReactNode;
  children?: ReactNode;
}) {
  const left = goal !== null && eaten !== null ? goal - eaten : null;
  const pct = goal && eaten !== null ? Math.min(1.15, eaten / goal) : 0;
  const fmt = (v: number) => Math.round(v).toLocaleString("en-GB");
  return (
    <section className="fh" aria-label="Today's food">
      <div className="fh-stage">
        {photo ? <img className="fh-photo" src={photo} alt="" /> : <DashClip clip={clip} label={`Dash: ${line}`} />}
        <div className="fh-top">
          <span className="fh-kick">{kicker}</span>
          {pills && <span className="fh-pills">{pills}</span>}
        </div>
        <p className="fh-line" aria-live="polite">{line}</p>
      </div>
      {eaten !== null && (
        <div className="fh-body">
          <div className="fh-big">
            <div>
              <CountUp className="fh-num" value={Math.abs(left ?? eaten)} format={fmt} />
              <span className="fh-unit">{left === null ? "kcal eaten" : left < 0 ? "kcal over" : "kcal left"}</span>
            </div>
            {goal !== null && (
              <div className="fh-sum" aria-label={`Goal ${fmt(goal)} minus food ${fmt(eaten)} equals ${fmt(goal - eaten)} kcal ${goal - eaten < 0 ? "over" : "left"}`}>
                <span><b className="num">{fmt(goal)}</b><small>Goal</small></span>
                <span><b className="num">{fmt(eaten)}</b><small>Eaten</small></span>
              </div>
            )}
          </div>
          {goal !== null && <div className={`fh-bar${pct > 1.05 ? " over" : ""}`} aria-hidden="true"><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>}
          {macros && macros.length > 0 && (
            <div className="fh-macros">
              {macros.map((m) => {
                const p = m.target ? Math.min(1, m.value / m.target) : 0;
                return (
                  <div key={m.label} className="fh-macro" aria-label={`${m.label} ${Math.round(m.value)} of ${m.target} g`}>
                    <span className="fh-ml"><span>{m.label}</span><b className="num">{Math.round(m.value)}<small>/{m.target} g</small></b></span>
                    <span className="fh-mbar"><i style={{ width: `${p * 100}%`, background: m.colour }} /></span>
                  </div>
                );
              })}
            </div>
          )}
          {children}
          {note && <div className="fh-note">{note}</div>}
        </div>
      )}
      {eaten === null && (children || note) && <div className="fh-body">{children}{note && <div className="fh-note">{note}</div>}</div>}
    </section>
  );
}
