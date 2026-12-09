import { useEffect, useState } from "react";
import type { FirstWin, FirstWinId } from "@apex/core";
import { DashClip } from "./dash";
import { dashFx } from "./drinkSound";
import { Icons } from "./icons";
import { Celebrate } from "./motion";
import "./dashWelcome.css";

/* The welcome flow with Dash (9 Dec 2026, after the Levla podcast): new clients FEEL the app before they use it.
   She runs in and waves, reacts when tapped, and the flow ends with three real first wins: sound, a tap, confetti twice,
   and "Day 1 started". Words come from core dashMoments. */

/** First screen: Dash sprints in, then waves. Tap her and she shows off. */
export function DashMeet({ name, onNext }: { name: string; onNext: () => void }) {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return (
    <section className="obd-meet" aria-label="Meet Dash">
      <div className="obd-stage">
        <DashClip clip="wave" intro="runin" introKey="welcome.meet" poke label="Dash the ostrich waves hello" />
        <span className="obd-tap" aria-hidden="true">Tap her</span>
      </div>
      <div className="obd-say">
        <b>{first ? `Hi ${first}, I'm Dash.` : "Hi, I'm Dash."}</b>
        <span>I'll be here every day: drinking with you, flexing when you train, and cheering every win.</span>
      </div>
      <button className="btn act block" onClick={() => { dashFx("pop"); onNext(); }}>Hi Dash <Icons.arrow width={16} height={16} /></button>
    </section>
  );
}

/** Three arcs that fill as the wins land. */
function WinRing({ done }: { done: number }) {
  const r = 26, c = 2 * Math.PI * r, gap = 6, seg = c / 3 - gap;
  return (
    <svg className="obd-ring" viewBox="0 0 64 64" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <circle key={i} cx="32" cy="32" r={r} pathLength={c} strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-(i * (seg + gap)) + c / 4}
          className={i < done ? "on" : ""} style={{ ["--i" as string]: i }} />
      ))}
      <text x="32" y="37" textAnchor="middle" className="obd-ring-n">{done}/3</text>
    </svg>
  );
}

/** Last screen: three first wins. `onWin` does the real thing (logging the water); then `onDone` leaves the flow. */
export function FirstWins({ wins, onWin, onDone, done: doneTitle, doneLine, doneClip }: {
  wins: FirstWin[]; onWin?: (id: FirstWinId) => void; onDone: () => void; done: string; doneLine: string; doneClip: string;
}) {
  const [done, setDone] = useState<FirstWinId[]>([]);
  const [last, setLast] = useState<FirstWin | null>(null);
  const [party, setParty] = useState(0);
  const all = done.length === wins.length;
  useEffect(() => {
    if (!all) return;
    dashFx("cheer");
    setParty(1);
    const t = window.setTimeout(() => setParty(2), 900); // a second burst: fireworks, not a sprinkle
    return () => window.clearTimeout(t);
  }, [all]);
  const win = (w: FirstWin) => {
    if (done.includes(w.id)) return;
    dashFx(w.id === "five" ? "cheer" : "pop");
    try { navigator.vibrate?.(w.id === "five" ? [20, 40, 20] : 25); } catch { /* not supported */ }
    onWin?.(w.id);
    setLast(w);
    setDone((d) => [...d, w.id]);
  };
  const clip = all ? doneClip : last?.clip ?? "idle-fit";
  return (
    <section className={`obd-wins${all ? " all" : ""}`} aria-label="Your first three wins">
      <div className="obd-stage short">
        <DashClip clip={clip} poke label={`Dash the ostrich, ${clip}`} />
        <WinRing done={done.length} />
      </div>
      <div className="obd-say" aria-live="polite">
        <b>{all ? doneTitle : last ? last.line : "Three quick wins. Tap each one."}</b>
        {all && <span>{doneLine}</span>}
      </div>
      {!all && (
        <ul className="obd-list">
          {wins.map((w, i) => {
            const on = done.includes(w.id);
            return (
              <li key={w.id} style={{ ["--i" as string]: i }}>
                <button className={`obd-win${on ? " on" : ""}`} onClick={() => win(w)} aria-pressed={on}>
                  <span className="obd-check" aria-hidden="true">{on ? <Icons.check width={16} height={16} strokeWidth={2.6} /> : i + 1}</span>
                  <span className="obd-win-copy"><b>{w.label}</b><small>{w.hint}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {all && <button className="btn act block obd-go" onClick={onDone}>Let's go <Icons.arrow width={16} height={16} /></button>}
      {party > 0 && <Celebrate key={party} big />}
    </section>
  );
}
