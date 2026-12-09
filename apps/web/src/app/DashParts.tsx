import { DRINKS, drinkLayers, drinkOf, formatMl, dashBody, dashBodyLine, dashClip, dashLine, dashLooks, dashMood, dashShareLine, dashWin, dashWornLook, type DashBody, type DashLookId, type DrinkKind, type Ring, type WaterEntry } from "@apex/core";
import { CountUp, dashPop, drinkSoundsMuted, pickDrinkSound, setDrinkSoundsMuted, DashPage, DashStage, DashVessel, DrinkGlass, DrinkPicker, Icons, dashLookSrc, drawDashCard } from "@apex/ui";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAppInfo } from "./AppContext";
import { useLaurels } from "./RewardParts";
import { shareCards, siteName } from "./shareImage";

/* Dash on the client app: Today's card and page, and the water fill. Words and rules live in core/dash.ts. */

const LOOK_KEY = "apex.dash.look";
const readLook = () => { try { return localStorage.getItem(LOOK_KEY); } catch { return null; } };
const BODY_KEY = "apex.dash.body";
const RANK_KEY = "apex.dash.rank";
/** Dash's body as Today last worked it out from the streak, so the water tracker shows the same Dash. */
const readBody = (): DashBody => { try { const b = localStorage.getItem(BODY_KEY); return b === "soft" || b === "ripped" ? b : "fit"; } catch { return "fit"; } };

/** Dash on Today, following today's rings and the streak. */
export function TodayDash({ rings, streakDays, clientName, say }: { rings: Ring[]; streakDays: number; clientName: string; say?: (m: string) => void }) {
  const { coachName } = useAppInfo();
  const { state } = useLaurels();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(readLook);
  const mood = dashMood(rings, new Date().getHours());
  const body = dashBody(streakDays);
  try { localStorage.setItem(BODY_KEY, body); } catch { /* private mode */ }
  const clip = dashClip(mood, body);
  const line = dashLine(mood, rings);
  const bodyLine = dashBodyLine(streakDays);
  const worn = dashWornLook(state.workouts, picked);
  const wear = (id: DashLookId) => {
    setPicked(id);
    try { localStorage.setItem(LOOK_KEY, id); } catch { /* private mode: still worn for this visit */ }
  };
  // A new Laurel rank unlocks a new look: Dash pops up once to say so.
  const looks = dashLooks(state.workouts);
  const unlocked = looks.filter((l) => l.unlocked);
  const newest = unlocked[unlocked.length - 1];
  useEffect(() => {
    if (!newest || newest.id === "rookie") return;
    let seen: string | null = null;
    try { seen = localStorage.getItem(RANK_KEY); localStorage.setItem(RANK_KEY, newest.id); } catch { return; }
    if (seen && seen !== newest.id) { const w = dashWin("rank", newest.name.replace(/ Dash$/, "")); dashPop(w.clip, w.line); }
  }, [newest?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const share = async () => {
    const text = dashShareLine(mood);
    const card = await drawDashCard({ picture: dashLookSrc(worn), line: text, name: clientName.split(" ")[0] ?? clientName, coach: coachName, site: siteName() });
    const msg = await shareCards([card], "dash-and-me", `${text} Trained by ${coachName} on APEX.`);
    if (msg) say?.(msg);
  };
  return (
    <>
      <DashStage clip={clip} mood={mood} line={line} bodyLine={bodyLine} onOpen={() => setOpen(true)} />
      {open && createPortal(
        <DashPage clip={clip} line={line} body={body} bodyLine={bodyLine} looks={looks} worn={worn} onWear={wear} onShare={() => void share()} onBack={() => setOpen(false)} />,
        document.body,
      )}
    </>
  );
}

/** The day's drinks, as Dash's coloured layers (the log is one day's). */
const layersOf = (log: WaterEntry[]) => (log[0] ? drinkLayers(log, log[0].day) : []);
const mixOf = (log: WaterEntry[]) => {
  const by = new Map<DrinkKind, number>();
  for (const e of log) by.set(e.drink ?? "water", (by.get(e.drink ?? "water") ?? 0) + e.ml);
  return DRINKS.filter((d) => by.has(d.id)).map((d) => ({ ...d, ml: by.get(d.id) ?? 0 }));
};

/** Dash as the water glass, at the size of the habit icon. */
export function DashWaterIcon({ log, goal, total }: { log: WaterEntry[]; goal: number; total: number }) {
  return <DashVessel size="mini" body={readBody()} goal={goal} layers={layersOf(log).map((l) => ({ colour: drinkOf(l.drink).colour, ml: l.ml }))} label={`${formatMl(total)} of ${formatMl(goal)} drunk`} />;
}

interface WaterProps {
  log: WaterEntry[]; total: number; goal: number;
  drink: DrinkKind; onPick: (d: DrinkKind) => void;
  onDrink: (ml: number) => void; onCustom: () => void;
}

function Stage({ log, total, goal }: { log: WaterEntry[]; total: number; goal: number }) {
  const pct = goal ? total / goal : 0;
  const mix = mixOf(log);
  return (
    <div className="dw-stage">
      <DashVessel body={readBody()} goal={goal} layers={layersOf(log).map((l) => ({ colour: drinkOf(l.drink).colour, ml: l.ml }))}
        label={`Dash is ${Math.round(Math.min(1, pct) * 100)}% full: ${mix.map((m) => `${m.label} ${m.ml} ml`).join(", ") || "nothing yet"}`} />
      <div className="dw-side">
        <div className="dw-pct num"><CountUp value={Math.round(Math.min(1, pct) * 100)} /><small>%</small></div>
        <div className="dw-mix">
          {mix.length ? mix.map((m) => <span key={m.id}><DrinkGlass drink={m.id} colour={m.colour} />{m.label}<em>{m.ml.toLocaleString("en-GB")} ml</em></span>)
            : <span style={{ color: "#5E5752" }}>Empty. Your first drink starts filling her.</span>}
        </div>
      </div>
    </div>
  );
}

function Controls({ drink, onPick, onDrink, onCustom }: Pick<WaterProps, "drink" | "onPick" | "onDrink" | "onCustom">) {
  const sizes = drink === "coffee" ? [60, 150, 250] : drink === "milk" || drink === "tea" ? [100, 250, 350] : [150, 250, 500];
  return (
    <>
      <DrinkPicker drinks={DRINKS} value={drink} onChange={(id) => { if (id !== drink) pickDrinkSound(id); onPick(id as DrinkKind); }} />
      <div className="dw-sizes" role="group" aria-label={`Add ${drinkOf(drink).label.toLowerCase()}`}>
        {sizes.map((ml) => <button key={ml} className="btn sec" onClick={() => onDrink(ml)} aria-label={`Add ${ml} ml of ${drinkOf(drink).label.toLowerCase()}`}>+{ml} ml</button>)}
        <button className="btn" onClick={onCustom}>Custom</button>
      </div>
    </>
  );
}

const headOf = (total: number, goal: number): ReactNode => {
  const left = Math.max(0, goal - total);
  return (
    <>
      <span className="eyebrow">Fill Dash</span>
      <h2 className="h2">{left ? "Every drink fills her up" : "Dash is full"}</h2>
      <div className="dw-line">today: <b><CountUp value={total} /></b> of {goal.toLocaleString("en-GB")} ml</div>
      {left ? null : <div className="dw-goal" role="status"><Icons.check width={13} height={13} strokeWidth={2.6} /> Goal reached · habit ticked</div>}
    </>
  );
};

/** Water on Habits with Dash on: she is the glass, and each drink fills her in its own colour. */
/** Sounds on or off for the drinks tracker; kept on the phone. */
function SoundToggle() {
  const [muted, setMuted] = useState(drinkSoundsMuted);
  const flip = () => { setDrinkSoundsMuted(!muted); setMuted(!muted); };
  const I = muted ? Icons.soundOff : Icons.sound;
  return <button className="iconbtn" onClick={flip} aria-pressed={!muted} aria-label={muted ? "Turn drink sounds on" : "Turn drink sounds off"}><I width={17} height={17} /></button>;
}

export function DashWaterCard(p: WaterProps & { onOpen: () => void }) {
  return (
    <div className="card dw-card">
      <div className="dw-head">
        <div>{headOf(p.total, p.goal)}</div>
        <div style={{ display: "flex", gap: 8 }}><SoundToggle /><button className="btn sm" onClick={p.onOpen}>Open <Icons.forward width={14} height={14} /></button></div>
      </div>
      <Stage log={p.log} total={p.total} goal={p.goal} />
      <Controls {...p} />
    </div>
  );
}

/** The full-screen water view with Dash, and today's drinks to undo. */
export function DashWaterFull(p: WaterProps & { onBack: () => void; onRemove: (e: WaterEntry) => void; clock: (iso: string) => string }) {
  return (
    <div className="dwx" role="dialog" aria-modal="true" aria-label="Drinks today">
      <div className="stack" style={{ gap: 14 }}>
        <div className="dw-head">
          <button className="iconbtn" onClick={p.onBack} aria-label="Back to habits"><Icons.back width={18} height={18} /></button>
          <SoundToggle />
        </div>
        <div>{headOf(p.total, p.goal)}</div>
        <Stage log={p.log} total={p.total} goal={p.goal} />
        <Controls {...p} />
        <div className="dwx-log">
          <h3 className="h3">Today</h3>
          {p.log.length ? p.log.map((e) => {
            const d = drinkOf(e.drink);
            return (
              <div key={e.id} className="wlog">
                <DrinkGlass drink={d.id} colour={d.colour} />
                <span className="grow ml">{d.label} (+{e.ml} ml)</span>
                <time className="small">{p.clock(e.at)}</time>
                <button className="iconbtn" onClick={() => p.onRemove(e)} aria-label={`Remove ${e.ml} ml of ${d.label.toLowerCase()} at ${p.clock(e.at)}`}>Undo</button>
              </div>
            );
          }) : <div className="small">Nothing yet. Pick a drink and a size when you drink.</div>}
        </div>
      </div>
    </div>
  );
}
