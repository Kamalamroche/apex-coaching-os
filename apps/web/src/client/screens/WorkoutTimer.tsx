import { DEFAULT_SETUP, HERO_IMAGES, TIMER_HELP, TIMER_KINDS, addTime, cleanSetup, endLive, liveClock, liveView, parseTimerCommand, pauseLive, resumeLive, skipLive, startLive, statusLine, timerClock, timerCue, timerPlan, timerSummary, type Heard, type LiveState, type TimerCommand, type TimerKind, type TimerSetup } from "@apex/core";
import { HeroBackdrop, Icons, Label, ScriptTitle, TimerControls, TimerDial, TimerKindArt, TimerStepper, type TimerDialView } from "@apex/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHandsFree, useWakeLock } from "../../app/handsFree";

/* Train → Timer: a hands-free interval timer on the client's own phone. Pick a timer, press start, put the phone
   down: the coach voice calls every round, halfway, the last 10 seconds and 3, 2, 1, and the client can say
   "pause", "add 30 seconds" or "where am I" without touching it. The coach's programme stays the coach's: this is a
   stopwatch for the session the coach set, nothing is logged or changed. */

const KEY = "apex-timer-v1";

interface Saved { setup: TimerSetup; voice: boolean; listen: boolean }

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (raw?.setup && TIMER_KINDS.some((k) => k.kind === raw.setup!.kind)) return { setup: cleanSetup(raw.setup), voice: raw.voice !== false, listen: !!raw.listen };
  } catch { /* first time */ }
  return { setup: DEFAULT_SETUP.intervals, voice: true, listen: false };
}

export function WorkoutTimer() {
  const [saved, setSaved] = useState<Saved>(load);
  const [running, setRunning] = useState(false);
  const { setup, voice, listen } = saved;
  const update = (patch: Partial<Saved>) => setSaved((s) => {
    const next = { ...s, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  const setKind = (kind: TimerKind) => update({ setup: setup.kind === kind ? setup : { ...DEFAULT_SETUP[kind] } });
  const set = (patch: Partial<TimerSetup>) => update({ setup: cleanSetup({ ...setup, ...patch }) });

  if (running) return <TimerRun setup={setup} voice={voice} listen={listen} setListen={(l) => update({ listen: l })} setVoice={(v) => update({ voice: v })} onClose={() => setRunning(false)} />;

  return (
    <>
      <div className="hero short side">
        <HeroBackdrop art={HERO_IMAGES.wod} />
        <div className="hero-body">
          <span className="gpill caps" style={{ alignSelf: "flex-start" }}>Timer · hands-free</span>
          <ScriptTitle script="Put the phone down"><span className="num">{timerSummary(setup).split(" · ").at(-1)}</span></ScriptTitle>
        </div>
      </div>
      <section>
        <div className="sect"><h2 className="h2">Pick a timer</h2></div>
        <div className="wt-kinds" role="radiogroup" aria-label="Timer type">
          {TIMER_KINDS.map((k) => (
            <button key={k.kind} type="button" role="radio" aria-checked={setup.kind === k.kind} className="wt-kind" onClick={() => setKind(k.kind)}>
              <TimerKindArt kind={k.kind} />
              <b>{k.label}</b>
              <small>{k.line}</small>
            </button>
          ))}
        </div>
      </section>
      {setup.kind !== "tabata" && (
        <section>
          <div className="sect"><h2 className="h2">Set it up</h2><span className="tiny num">{timerSummary(setup)}</span></div>
          <div className="wt-steps">
            {setup.kind === "intervals" && <>
              <TimerStepper label="Work" value={setup.work} shown={liveClock(setup.work)} step={5} min={5} max={600} onChange={(work) => set({ work })} />
              <TimerStepper label="Rest" value={setup.rest} shown={liveClock(setup.rest)} step={5} min={0} max={600} onChange={(rest) => set({ rest })} />
              <TimerStepper label="Rounds" value={setup.rounds} shown={String(setup.rounds)} step={1} min={1} max={60} onChange={(rounds) => set({ rounds })} />
            </>}
            {setup.kind === "emom" && <>
              <TimerStepper label="Every" value={setup.every} shown={liveClock(setup.every)} step={15} min={15} max={300} onChange={(every) => set({ every })} />
              <TimerStepper label="Rounds" value={setup.rounds} shown={String(setup.rounds)} step={1} min={1} max={60} onChange={(rounds) => set({ rounds })} />
            </>}
            {(setup.kind === "amrap" || setup.kind === "fortime") && (
              <TimerStepper label={setup.kind === "amrap" ? "Minutes" : "Time cap"} value={setup.minutes} shown={`${setup.minutes} min`} step={1} min={1} max={90} onChange={(minutes) => set({ minutes })} />
            )}
          </div>
        </section>
      )}
      <section>
        <div className="sect"><h2 className="h2">Hands-free</h2></div>
        <div className="card wt-voice">
          <label className="wt-switch">
            <span className="wt-ico"><Icons.sound width={18} height={18} /></span>
            <span className="grow"><span className="h3">Coach voice</span><small>Calls each round, halfway, the last 10 seconds and 3, 2, 1. Off: beeps only.</small></span>
            <input type="checkbox" checked={voice} onChange={(e) => update({ voice: e.target.checked })} />
          </label>
          <label className="wt-switch">
            <span className="wt-ico"><Icons.mic width={18} height={18} /></span>
            <span className="grow"><span className="h3">Listen for commands</span><small>Say “pause”, “add 30 seconds”, “next” or “where am I”. Your phone hears you; nothing is recorded.</small></span>
            <input type="checkbox" checked={listen} onChange={(e) => update({ listen: e.target.checked })} />
          </label>
        </div>
      </section>
      <button className="btn act block" style={{ minHeight: 56 }} onClick={() => setRunning(true)}><Icons.play width={20} height={20} /> Start {TIMER_KINDS.find((k) => k.kind === setup.kind)?.label}</button>
      <div className="tiny" style={{ textAlign: "center" }}><Label kind="data">Data</Label> A timer only. Your coach's plan and your log don't change.</div>
    </>
  );
}

/* ---------- Beeps for when the voice is off (and a tone under it at each change) ---------- */

let audio: AudioContext | null = null;
function beep(freq: number, ms: number) {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    o.type = "sine";
    g.gain.setValueAtTime(0.0001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000 + 0.02);
  } catch { /* no audio here */ }
}
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };

function TimerRun({ setup, voice, listen, setListen, setVoice, onClose }: { setup: TimerSetup; voice: boolean; listen: boolean; setListen: (l: boolean) => void; setVoice: (v: boolean) => void; onClose: () => void }) {
  const plan = useMemo(() => timerPlan(setup), [setup]);
  const [state, setState] = useState<LiveState>(() => startLive(plan, "", Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const v = liveView(state, now);
  const finished = v.status === "done" || v.status === "ended";
  const heardRef = useRef<Heard | null>(null);
  // Time taken when ended early, so the finished dial shows what was really done.
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const elapsedNow = (t: number) => {
    const w = liveView(state, t);
    if (!w.block) return plan.blocks.slice(1).reduce((a, b) => a + b.seconds, 0);
    return plan.blocks.slice(1, w.index).reduce((a, b) => a + b.seconds, 0) + (w.index > 0 ? w.block.seconds - w.left : 0);
  };

  useEffect(() => {
    if (state.status !== "live") return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [state]);

  const act = (c: TimerCommand) => {
    const t = Date.now();
    setNow(t);
    switch (c.kind) {
      case "pause": setState((s) => pauseLive(s, t)); hf.say("Paused. Say resume when you're ready.", { interrupt: true }); return;
      case "resume": case "start":
        if (finished) { reset(); return; }
        setState((s) => resumeLive(s, t)); if (state.status === "paused") hf.say("Go.", { interrupt: true }); return;
      case "next": setState((s) => skipLive(s, t)); return;
      case "back": setState((s) => skipLive(s, t, -1)); return;
      case "add": setState((s) => addTime(s, t, c.seconds)); hf.say(`Added ${c.seconds >= 60 && c.seconds % 60 === 0 ? `${c.seconds / 60} minute${c.seconds > 60 ? "s" : ""}` : `${c.seconds} seconds`}.`, { interrupt: true }); return;
      case "status": hf.say(statusLine(setup, plan, liveView(state, t)), { interrupt: true }); return;
      case "help": hf.say(TIMER_HELP, { interrupt: true }); return;
      case "reset": reset(); return;
      case "finish": setEndedAt(elapsedNow(t)); setState((s) => endLive(s, t)); return;
      case "stopListening": setListen(false); hf.say("Stopped listening.", { interrupt: true }); return;
    }
  };
  const actRef = useRef(act);
  actRef.current = act;
  const hf = useHandsFree<TimerCommand>(listen && !finished, (c) => actRef.current(c), parseTimerCommand);
  useWakeLock(!finished);
  const reset = () => { heardRef.current = null; setEndedAt(null); const t = Date.now(); setNow(t); setState(startLive(plan, "", t)); };

  // The coach voice (or beeps), once per moment.
  useEffect(() => {
    const line = timerCue(setup, plan, v, heardRef.current);
    const changed = heardRef.current && heardRef.current.index !== v.index;
    heardRef.current = { index: v.index, left: v.left };
    if (!line) return;
    const count = /^[123]$/.test(line);
    if (changed || finished) buzz(finished ? [200, 100, 200, 100, 400] : 250);
    if (voice && hf.supported.speak) hf.say(line, { interrupt: !count && !changed ? false : true });
    else if (count) beep(880, 140);
    else if (changed || finished) beep(finished ? 660 : 1320, finished ? 700 : 380);
  }, [v.index, v.left, v.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = plan.blocks.filter((b) => b.kind === "work").length;
  const doneRounds = plan.blocks.slice(0, Math.min(v.index, plan.blocks.length)).filter((b) => b.kind === "work").length;
  const tone: TimerDialView["tone"] = finished ? "done" : v.status === "paused" ? "paused" : v.block?.name === "Get ready" ? "ready" : v.block?.kind === "rest" ? "rest" : "work";
  const dial: TimerDialView = {
    phase: finished ? "Done" : v.status === "paused" ? "Paused" : v.block?.name === "Get ready" ? "Get ready" : v.block?.kind === "rest" ? "Rest" : setup.kind === "fortime" ? "Time taken" : "Work",
    tone,
    clock: finished ? liveClock(endedAt ?? elapsedNow(now)) : timerClock(setup, v),
    name: finished ? "Great work" : v.block?.kind === "work" ? (setup.kind === "amrap" || setup.kind === "fortime" ? v.block.name : total > 1 ? `Round ${doneRounds + 1} of ${total}` : v.block.name) : v.next ? `Round ${doneRounds + 1} next` : "",
    progress: finished ? 1 : v.progress,
    rounds: total,
    done: finished ? total : doneRounds,
    next: finished ? null : v.next ? (v.next.kind === "rest" ? `Rest ${liveClock(v.next.seconds)}` : setup.kind === "emom" ? v.next.name : total > 1 ? `Work ${liveClock(v.next.seconds)}` : null) : "Finish",
  };
  const micLabel = hf.micProblem ? "Mic blocked" : !hf.supported.listen ? "No mic here" : listen ? (hf.listening ? "Listening" : "Speaking") : "Mic off";

  return (
    <div className={`wt-screen dark-scope ${tone}`} role="dialog" aria-label="Workout timer">
      <div className="wt-bar">
        <button className="wt-pill" onClick={onClose} aria-label="Close the timer"><Icons.close width={16} height={16} /> Close</button>
        <div className="row" style={{ gap: 6 }}>
          <button className={`wt-pill ${voice ? "on" : ""}`} aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? <Icons.sound width={15} height={15} /> : <Icons.soundOff width={15} height={15} />} Voice</button>
          {hf.supported.listen && <button className={`wt-pill ${listen && !hf.micProblem ? "on" : ""}`} aria-pressed={listen} onClick={() => setListen(!listen)}><span className="wt-dot" />{micLabel}</button>}
        </div>
      </div>
      <TimerDial v={dial} title={plan.title}>
        <TimerControls paused={v.status === "paused"} done={finished} onBack={() => act({ kind: "back" })} onNext={() => act({ kind: "next" })}
          onToggle={() => act(finished ? { kind: "reset" } : v.status === "paused" ? { kind: "resume" } : { kind: "pause" })} />
        <div className="wt-extras">
          {!finished && <button className="wt-pill" onClick={() => act({ kind: "add", seconds: 30 })}><Icons.plus width={15} height={15} /> 30 s</button>}
          {!finished && <button className="wt-pill" onClick={() => act({ kind: "finish" })}><Icons.stop width={14} height={14} /> End</button>}
          {finished && <button className="wt-pill on" onClick={onClose}><Icons.check width={15} height={15} /> Done</button>}
        </div>
      </TimerDial>
      <div className="wt-heard">{listen && hf.heard ? <>Heard: <q>{hf.heard}</q></> : listen ? "Say “where am I”, “pause” or “add 30 seconds”" : ""}</div>
    </div>
  );
}
