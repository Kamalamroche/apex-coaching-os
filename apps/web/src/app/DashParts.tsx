import { DRINKS, drinkPhoto, DASH_REWARDS, boxDraft, isNewThisMonth, openDashBox, collectionLine, unlockedMoves, type DashQuest, type DashReward, dashGreeting, bedtimeGoal, dashReminder, isTaken, waterGoalMl, waterOn, drinkLayers, drinkOf, dashBody, dashFrequency, dashPeek, localDate, type DashFrequency, type DashPeekPage, dashBodyLine, dashClip, dashLine, dashLooks, dashMood, dashShareLine, dashWin, dashWornLook, type DashBody, type DashLookId, type DrinkKind, type Ring, type WaterEntry } from "@apex/core";
import { BoxReveal, QuestCard, CountUp, dashPop, drinkSoundsMuted, pickDrinkSound, setDrinkSoundsMuted, DashPage, DashPeek, DashStage, DashVessel, DrinkPicker, Icons, dashLookSrc, drawDashCard } from "@apex/ui";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { useApexState } from "@apex/core/react";
import { useFeatures } from "../data/features";
import { useLifestyle } from "../data/LifestyleContext";
import { useStore } from "../data/StoreContext";
import { createPortal } from "react-dom";
import { useAppInfo } from "./AppContext";
import { useLaurels } from "./RewardParts";
import { shareCards, siteName } from "./shareImage";
import { PostToTeam } from "./TeamParts";
import { useTeamApi } from "../data/team";

/* Dash on the client app: Today's card and page, and the water fill. Words and rules live in core/dash.ts. */

const LOOK_KEY = "apex.dash.look";
const readLook = () => { try { return localStorage.getItem(LOOK_KEY); } catch { return null; } };
const BODY_KEY = "apex.dash.body";
const RANK_KEY = "apex.dash.rank";
/** Dash's body as Today last worked it out from the streak, so the water tracker shows the same Dash. */
const readBody = (): DashBody => { try { const b = localStorage.getItem(BODY_KEY); return b === "soft" || b === "ripped" ? b : "fit"; } catch { return "fit"; } };

/* Dash's boxes, kept on the phone: what's been found, and which day's box opened to what. */
const BOX_KEY = "apex.dash.box";
interface BoxStore { owned: string[]; opened: Record<string, string>; doubles?: string[] }
const readBoxes = (): BoxStore => {
  if (typeof location !== "undefined") { const u = new URLSearchParams(location.search); if (u.has("demo") && u.get("quest") === "fresh") return { owned: [], opened: {} }; }
  try { const v = JSON.parse(localStorage.getItem(BOX_KEY) ?? "null") as BoxStore | null; if (v && Array.isArray(v.owned) && v.opened) return v; } catch { /* fresh */ }
  return { owned: [], opened: {} };
};
export const monthOf = (day: string) => day.slice(0, 7);

/** The daily quest's box: locked until the quest is done, then opened once that day. Repeats become stickers. */
export function useDashBoxes() {
  const [store, setStore] = useState<BoxStore>(readBoxes);
  const open = (day: string, seed: string): { reward: DashReward; isNew: boolean } => {
    const already = store.opened[day];
    if (already) { const r = DASH_REWARDS.find((x) => x.id === already)!; return { reward: r, isNew: false }; }
    const reward = openDashBox(seed, store.owned, Object.keys(store.opened).length, monthOf(day));
    const isNew = !store.owned.includes(reward.id);
    const doubles = store.doubles ?? [];
    const next = { owned: isNew ? [...store.owned, reward.id] : store.owned, opened: { ...store.opened, [day]: reward.id }, doubles: isNew || doubles.includes(reward.id) ? doubles : [...doubles, reward.id] };
    setStore(next);
    try { localStorage.setItem(BOX_KEY, JSON.stringify(next)); } catch { /* private mode: still opened for this visit */ }
    return { reward, isNew };
  };
  const stickers = (store.doubles ?? []).map((id) => DASH_REWARDS.find((x) => x.id === id)).filter((x): x is DashReward => !!x)
    .map((r) => (r.kind === "kit" ? dashLookSrc(`kit-${r.id}`) : `/dash/${r.clip}.webp`));
  return { owned: store.owned, stickers, todays: (day: string) => DASH_REWARDS.find((x) => x.id === store.opened[day]) ?? null, open };
}

/** Sample app only: ?quest=done shows the box ready to open; ?quest=fresh also forgets earlier boxes. */
const demoQuestDone = () => { if (typeof location === "undefined") return false; const q = new URLSearchParams(location.search).get("quest"); return q === "done" || q === "fresh"; };

/** Dash's body as Today last saw it, for share stickers elsewhere. */
export const dashBodyNow = readBody;

/** Dash on Today, following today's rings and the streak. */
export function TodayDash({ rings, streakDays, clientName, say, frequency, chatter, quest }: { rings: Ring[]; streakDays: number; clientName: string; say?: (m: string) => void; frequency?: DashFrequency | null; chatter?: string[]; quest?: DashQuest | null }) {
  const { coachName, mode } = useAppInfo();
  const { state } = useLaurels();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(readLook);
  const boxes = useDashBoxes();
  const [reveal, setReveal] = useState<{ reward: DashReward; isNew: boolean } | null>(null);
  const [posting, setPosting] = useState<DashReward | null>(null);
  const on = useFeatures();
  const team = useTeamApi();
  const day = localDate(new Date());
  const q = quest && mode === "demo" && demoQuestDone() ? { ...quest, progress: 1, done: true, detail: "Done today" } : quest;
  const todays = boxes.todays(day);
  // The moment the quest is done, Dash pops up to say her box is waiting (once a day).
  useEffect(() => {
    if (!q?.done || todays) return;
    const key = `apex.dash.quest.${day}`;
    try { if (localStorage.getItem(key)) return; } catch { return; }
    const t = window.setTimeout(() => { try { localStorage.setItem(key, "1"); } catch { /* private mode */ } dashPop("cheer", "Quest done! Dash found a box for you on Today."); }, 900);
    return () => window.clearTimeout(t);
  }, [q?.done, todays?.id, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const moves = unlockedMoves(boxes.owned);
  const mood = dashMood(rings, new Date().getHours());
  const body = dashBody(streakDays);
  try { localStorage.setItem(BODY_KEY, body); } catch { /* private mode */ }
  // Missed sessions, a short week or a comeback come first: then the rings decide.
  const clip = frequency?.clip ?? dashClip(mood, body);
  const line = frequency?.line ?? dashLine(mood, rings);
  const bodyLine = dashBodyLine(streakDays);
  const worn: string = picked?.startsWith("kit-") && boxes.owned.includes(picked.slice(4)) ? picked : dashWornLook(state.workouts, picked);
  const wear = (id: DashLookId | string) => {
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
  // Back after a gap: Dash pops up once that day to welcome them.
  useEffect(() => {
    if (frequency?.kind !== "welcome") return;
    const key = `apex.dash.welcome.${new Date().toDateString()}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { return; }
    dashPop("welcome", "Welcome back. Dash missed you.");
  }, [frequency?.kind]);
  // Her hello for this part of the day (a wave in the morning), once each, unless a missed-training mood says more.
  useEffect(() => {
    if (frequency) return;
    const g = dashGreeting(new Date().getHours(), clientName);
    const key = `apex.dash.hello.${new Date().toDateString()}.${g.part}`;
    try { if (localStorage.getItem(key)) return; } catch { return; }
    // Marked as seen only once she has actually popped up, so a quick re-render never swallows the hello.
    const t = window.setTimeout(() => { try { localStorage.setItem(key, "1"); } catch { /* private mode */ } dashPop(g.clip, g.line); }, 1200);
    return () => window.clearTimeout(t);
  }, [frequency?.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const share = async () => {
    const text = dashShareLine(mood);
    const card = await drawDashCard({ picture: dashLookSrc(worn), line: text, name: clientName.split(" ")[0] ?? clientName, coach: coachName, site: siteName(), stickers: boxes.stickers });
    const msg = await shareCards([card], "dash-and-me", `${text} Coached by ${coachName} on APEX. https://${siteName()}`);
    if (msg) say?.(msg);
  };
  const shareFind = async (r: DashReward) => {
    const text = `Dash and I found the ${r.name.toLowerCase()}.`;
    const card = await drawDashCard({ picture: r.kind === "kit" ? dashLookSrc(`kit-${r.id}`) : `/dash/${r.clip}.webp`, line: text, name: clientName.split(" ")[0] ?? clientName, coach: coachName, site: siteName() });
    const msg = await shareCards([card], "dash-and-me", `${text} Coached by ${coachName} on APEX. https://${siteName()}`);
    if (msg) say?.(msg);
  };
  return (
    <>
      {q && <QuestCard quest={q} box={todays ? "opened" : q.done ? "ready" : "locked"} reward={todays} collection={collectionLine(boxes.owned, monthOf(day))}
        onOpenBox={() => setReveal(boxes.open(day, `${day}|${clientName}`))} onSeeReward={() => setOpen(true)} />}
      <DashStage clip={clip} intro={frequency?.intro} mood={frequency?.kind ?? mood} line={line} bodyLine={bodyLine} onOpen={() => setOpen(true)} chatter={frequency ? undefined : chatter} moves={moves} />
      {reveal && <BoxReveal reward={reveal.reward} isNew={reveal.isNew} fresh={reveal.isNew && isNewThisMonth(reveal.reward, monthOf(day))} onClose={() => setReveal(null)}
        onWear={reveal.reward.kind === "kit" && reveal.isNew ? () => { wear(`kit-${reveal.reward.id}`); setReveal(null); setOpen(true); } : undefined}
        onPost={team && on("community") && reveal.reward.rarity !== "common" ? () => { setPosting(reveal.reward); setReveal(null); } : undefined}
        onShare={() => void shareFind(reveal.reward)} />}
      {posting && <PostToTeam draft={boxDraft(posting, coachName)} say={say} onClose={() => setPosting(null)} />}
      {open && createPortal(
        <DashPage clip={clip} line={line} body={body} bodyLine={bodyLine} looks={looks} worn={worn} onWear={wear} onShare={() => void share()} onBack={() => setOpen(false)} owned={boxes.owned} moves={moves} />,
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
          {mix.length ? mix.map((m) => <span key={m.id}><i style={{ background: m.colour }} />{m.label}<em>{m.ml.toLocaleString("en-GB")} ml</em></span>)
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
      <DrinkPicker drinks={DRINKS.map((d) => ({ ...d, photo: drinkPhoto(d.id) }))} value={drink} onChange={(id) => { if (id !== drink) pickDrinkSound(id); onPick(id as DrinkKind); }} />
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
        <button className="btn sm" onClick={p.onOpen}>Open <Icons.forward width={14} height={14} /></button>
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
                <i style={{ background: d.colour }} />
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

const PREVIEW = ["hide", "faint", "away", "sad", "nudge", "welcome"] as const;
/** Sample app only: ?dash=hide (or faint, away, sad, nudge, welcome) shows that moment, so the coach can preview it. */
function demoPreview(): DashFrequency | null {
  if (typeof location === "undefined") return null;
  const k = new URLSearchParams(location.search).get("dash");
  if (!k || !(PREVIEW as readonly string[]).includes(k)) return null;
  const today = localDate(new Date());
  const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return localDate(d); };
  if (k === "sad") return { kind: "sad", clip: "noodle", missed: 2, line: "2 of 4 sessions this week. Dash is sulking, but next week is a clean slate." };
  const days = { hide: [ago(2)], faint: [ago(3)], away: [], nudge: [ago(1)], welcome: [ago(6), today] }[k as "hide"] ?? [];
  return dashFrequency({ today, trainedDays: days, plannedDays: [0, 1, 2, 3, 4, 5, 6], hour: 17, since: ago(10) });
}

/** How Dash feels about the coach's planned sessions, from the client's real sessions. Null for a client with none yet. */
export function useDashFrequency(): DashFrequency | null {
  const store = useStore();
  const { mode } = useAppInfo();
  const { history, program, log } = useApexState(store);
  return useMemo(() => {
    if (mode === "demo") return demoPreview();
    const sessions = history.sessions ?? [];
    if (!sessions.length) return null;
    const trainedDays = sessions.map((s) => localDate(new Date(s.at)));
    const today = localDate(new Date());
    if (log) trainedDays.push(today);
    const since = [...trainedDays].sort()[0];
    return dashFrequency({ today, trainedDays, plannedDays: [...new Set(program.days.map((d) => d.dayIndex))], hour: new Date().getHours(), since });
  }, [mode, history.sessions, program.days, log]);
}

/** Dash at the top of a page, live. Follows the coach's Dash switch. */
export function PagePeek({ page, trainedToday, plannedToday, unread, frequency, onOpen }: { page: DashPeekPage; trainedToday?: boolean; plannedToday?: boolean; unread?: number; frequency?: DashFrequency | null; onOpen?: () => void }) {
  const on = useFeatures();
  const { coachName } = useAppInfo();
  if (!on("dash")) return null;
  const p = frequency && frequency.kind !== "nudge" ? frequency : dashPeek(page, { hour: new Date().getHours(), trainedToday, plannedToday, unread, coach: coachName });
  return <DashPeek page={page} clip={p.clip} intro={(p as { intro?: string }).intro} line={p.line} onOpen={onOpen} />;
}

const REMIND_KEY = "apex.dash.remind";
/** Dash's reminders for water, supplements and bedtime: a pop-up once per moment, checked every few minutes while the app is open. */
export function useDashReminders(on: boolean) {
  const life = useLifestyle();
  const { mode } = useAppInfo();
  // Sample app preview: ?dash=water, pills or bed pops that reminder.
  useEffect(() => {
    if (!on || mode !== "demo" || typeof location === "undefined") return;
    const k = new URLSearchParams(location.search).get("dash");
    const demo = k === "water" ? dashReminder({ hour: 14, water: { ml: 600, goal: 2500 } })
      : k === "pills" ? dashReminder({ hour: 9, supplements: [{ name: "Creatine", when: "breakfast", taken: false }, { name: "Vitamin D", when: "breakfast", taken: false }] })
      : k === "bed" ? dashReminder({ hour: 22, minute: 0, bedtime: 270 }) : null;
    if (!demo) return;
    const t = window.setTimeout(() => dashPop(demo.clip, demo.line), 2500);
    return () => window.clearTimeout(t);
  }, [on, mode]);
  useEffect(() => {
    if (!on || life.status !== "ready" || mode === "demo") return;
    const check = () => {
      const d = new Date();
      const day = localDate(d);
      const waterHabit = life.habits.find((h) => h.kind === "water");
      const sleepHabit = life.habits.find((h) => h.kind === "sleep");
      const r = dashReminder({
        hour: d.getHours(), minute: d.getMinutes(),
        water: waterHabit ? { ml: waterOn(life.water, day), goal: waterGoalMl(waterHabit.title) } : null,
        bedtime: sleepHabit ? bedtimeGoal(sleepHabit.title) : null,
        supplements: (life.supplementsReady ? life.supplements : []).map((s) => ({ name: s.name, when: s.when, taken: isTaken(life.supplementTicks, s.id, day) })),
      });
      if (!r) return;
      const key = `${REMIND_KEY}.${day}.${r.key}`;
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { return; }
      dashPop(r.clip, r.line);
    };
    const first = window.setTimeout(check, 4000);
    const every = window.setInterval(check, 5 * 60 * 1000);
    const vis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearTimeout(first); window.clearInterval(every); document.removeEventListener("visibilitychange", vis); };
  }, [on, life]); // eslint-disable-line react-hooks/exhaustive-deps
}
