import {
  EXERCISES, bestMoment, carsLifted, topSet, muscleHighlights,
  HERO_IMAGES, afterSet, blockAt, heroForExercise, blockLabel, buildSummary, distanceMetres, completedSets, countPersonalBests, defaultBarFor, exerciseFor, formatRest, initialSets, isPersonalBest,
  sessionVolume, setTargets, previousShort, splitWarmup, workoutDraft, VOICE_HELP, cuesLine, introLine, loggedLine, restStartLine, restTickLine, spokenTarget, type SpokenSet, type VoiceCommand, shareCardData, summaryMessage, stravaStrengthPost, timedSeconds, totalSets, usesPlates, type ExerciseComment, type Readiness, type SessionLog, type SessionSets, type SetEntry, type TrainingHistory, type Workout,
} from "@apex/core";
import { BestMoment, CarsMoment, MuscleMap, MetricRow, MetricRows, CountUp, DemoClip, Icons, PocketLock, HeroBackdrop, Sheet, YoutubePlayer, LiquidPill, Rolling, Celebrate, WeightWheel, WheelInput, SwipeRow, SwipeStart, SwipeTip, Tint, useSwipe, useUnits } from "@apex/ui";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useAppInfo } from "../../app/AppContext";
import { WorkoutSummaryCard } from "../../app/WorkoutSummary";
import { useStore } from "../../data/StoreContext";
import { FormCheckSheet } from "./FormCheck";
import { ExerciseCommentSheet } from "./ExerciseComment";
import { ExerciseInfoSheet } from "./ExerciseCard";
import { PlateCalculator, PlateStrip } from "./PlateCalculator";
import { WorkoutOverviewSheet } from "./DayPreview";
import { WarmUp } from "./WarmUp";
import { ReadinessCheck } from "./Readiness";
import { ShareWorkout } from "./ShareWorkout";
import { DashClip } from "@apex/ui";
import { useFeatures } from "../../data/features";
import { PostToTeam } from "../../app/TeamParts";
import { useTeamApi } from "../../data/team";
import { useStravaPost } from "../../data/ActivityContext";
import { useHandsFree, useWakeLock } from "../../app/handsFree";

const RPE_SCALE = [6, 7, 8, 9, 10];

/** Guided workout: one exercise per screen, pre-filled sets, auto rest timer. Supersets, giant sets and circuits
    move station to station and rest after the round; timed stations get a work countdown. */
export function Player({ onExit, onDone, workout }: { onExit: () => void; onDone: () => void; /** An extra session from the coach's shelf instead of today's planned day. */ workout?: Workout }) {
  const store = useStore();
  const u = useUnits();
  // Snapshot the program at start so a coach edit mid-session can't reshuffle the sets being logged.
  // The warm-up runs on its own screen before set 1; the session, its sets and summary are the main training only.
  const [plan] = useState(() => splitWarmup(workout ?? store.get().workout));
  const [w, setW] = useState(() => plan.main);
  const [warmed, setWarmed] = useState(plan.warmup.length === 0);
  const { coachName: warmCoach } = useAppInfo();
  /** Undefined until the client answers or skips the readiness check. */
  const [readiness, setReadiness] = useState<Readiness | null | undefined>(undefined);
  // Bests and last session as they were before this workout, so the summary compares against them.
  const [history] = useState(() => store.get().history);
  const [idx, setIdx] = useState(0);
  const [sets, setSets] = useState<SessionSets>(() => initialSets(w));
  const [rpe, setRpe] = useState<Record<string, number>>({});
  const [rest, setRest] = useState<{ left: number; total: number } | null>(null);
  /** Work countdown for a timed station ("40s"): the set ticks itself off when it reaches zero. */
  const [work, setWork] = useState<{ key: string; set: number; left: number; total: number } | null>(null);
  const [showCues, setShowCues] = useState(false);
  /** Anatomy, technique and notes for the exercise on screen. */
  const [about, setAbout] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [plates, setPlates] = useState(false);
  const [overview, setOverview] = useState(false);
  const [filming, setFilming] = useState(false);
  /* A coach's YouTube demo opens in YouTube's own player, never under our hero overlays. */
  const [watching, setWatching] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [comments, setComments] = useState<ExerciseComment[]>([]);
  /** Exercises a form check video was sent for in this session. */
  const [filmed, setFilmed] = useState<Record<number, boolean>>({});
  /** Bar chosen in the plate calculator, per exercise, for this session. */
  const [barKg, setBarKg] = useState<Record<number, number>>({});
  const startedAt = useRef(Date.now());
  /** Hands-free: the coach voice talks the client through, and they answer by voice. The pocket screen ignores stray touches. */
  const [hf, setHf] = useState(false);
  const [locked, setLocked] = useState(false);
  const hfCmd = useRef<(c: VoiceCommand) => void>(() => {});
  const voice = useHandsFree(hf && readiness !== undefined && !finishing, (c) => hfCmd.current(c));
  useWakeLock(hf && !finishing);
  /** Where the client goes after the rest that is starting, for the rest announcement. */
  const afterRestIdx = useRef<number | null>(null);
  /** The short pause before moving to the next station of a block. A tap on Next or Back cancels it, so the screen never jumps on its own afterwards. */
  const advance = useRef<number | undefined>(undefined);
  const goTo = (i: number) => { window.clearTimeout(advance.current); advance.current = undefined; setIdx(i); setShowCues(false); setAbout(false); };
  useEffect(() => () => window.clearTimeout(advance.current), []);
  /** Swipe the exercise photo left for the next exercise, right to go back, like turning pages. */
  const heroSwipe = useSwipe({
    left: () => { if (idx < w.items.length - 1) { goTo(idx + 1); window.scrollTo(0, 0); } },
    right: () => { if (idx > 0) { goTo(idx - 1); window.scrollTo(0, 0); } },
  });
  const loadWords = (kg: number) => (kg > 0 ? `${u.w(kg)} ${u.weight === "kg" ? "kilos" : "pounds"}` : null);
  const spokenSetAt = (i: number, from: SessionSets = sets): SpokenSet | null => {
    const item = w.items[i];
    if (!item) return null;
    const list = from[item.key] ?? [];
    const n = list.findIndex((x) => !x.done);
    const k = n < 0 ? Math.max(0, list.length - 1) : n;
    const tg = setTargets(item)[k];
    const kg = Number(String(list[k]?.kg ?? "").replace(",", ".")) || tg?.kg || item.kg;
    return { exercise: exerciseFor(item).name, set: Math.min(k + 1, item.sets), sets: item.sets, reps: tg?.reps ?? item.reps, load: tg && tg.kg === 0 && !item.kg ? null : loadWords(kg), circuit: item.blockStyle === "circuit" };
  };
  const hfRef = useRef(hf);
  hfRef.current = hf && !finishing;
  // A new exercise (not mid-rest): say what it is and the set to do.
  useEffect(() => {
    if (!hfRef.current || rest) return;
    const sp = spokenSetAt(idx);
    if (sp) voice.say(introLine(sp, w.items[idx]?.note));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);
  // The rest: announce it, count the end down, then say the next set.
  const restWas = useRef(false);
  useEffect(() => {
    if (!hfRef.current) { restWas.current = !!rest; return; }
    if (rest) {
      if (!restWas.current) voice.say(restStartLine(rest.total, spokenSetAt(afterRestIdx.current ?? idx)));
      else { const line = restTickLine(rest.left, rest.total); if (line) voice.say(line); }
    } else if (restWas.current) {
      const sp = spokenSetAt(idx);
      if (sp) voice.say(introLine(sp, null));
    }
    restWas.current = !!rest;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest?.left, rest === null]);
  // A timed set: count the end down.
  useEffect(() => {
    if (!hfRef.current || !work) return;
    if (work.left === work.total) voice.say(`Go. ${work.total} seconds.`);
    else if (work.left === 10 && work.total > 15) voice.say("10 seconds.");
    else if (work.left > 0 && work.left <= 3) voice.say(String(work.left));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work?.left]);

  useEffect(() => {
    if (!rest) return;
    if (rest.left <= 0) {
      try { navigator.vibrate?.(200); } catch { /* not supported */ }
      setRest(null);
      return;
    }
    const id = setTimeout(() => setRest((r) => r && { ...r, left: r.left - 1 }), 1000);
    return () => clearTimeout(id);
  }, [rest]);

  useEffect(() => {
    if (!work) return;
    if (work.left <= 0) {
      try { navigator.vibrate?.([120, 80, 120]); } catch { /* not supported */ }
      setWork(null);
      complete(work.key, work.set);
      return;
    }
    const id = setTimeout(() => setWork((x) => x && { ...x, left: x.left - 1 }), 1000);
    return () => clearTimeout(id);
    // complete() reads this render's sets; only the tick matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work]);

  /** Marks a set done, then rests and/or moves to the next station of the block. */
  function complete(key: string, i: number, patch: Partial<SetEntry> = {}) {
    const at = w.items.findIndex((x) => x.key === key);
    const after = { ...sets, [key]: (sets[key] ?? []).map((x, j) => (j === i ? { ...x, ...patch, done: true } : x)) };
    setSets(after);
    const { next, restSeconds } = afterSet(w, after, at);
    afterRestIdx.current = next ?? at;
    if (restSeconds) setRest({ left: restSeconds, total: restSeconds });
    window.clearTimeout(advance.current);
    if (next !== null) advance.current = window.setTimeout(() => { advance.current = undefined; setIdx(next); setShowCues(false); window.scrollTo(0, 0); }, 350);
  }

  if (readiness === undefined) {
    return (
      <ReadinessCheck workout={w} history={history.readiness} onExit={onExit} onStart={(r, session) => {
        setReadiness(r);
        setW(session);
        setSets(initialSets(session));
        startedAt.current = Date.now();
      }} />
    );
  }

  if (!warmed) return <WarmUp items={plan.warmup} coachName={warmCoach} onExit={onExit} onDone={() => { setWarmed(true); startedAt.current = Date.now(); window.scrollTo(0, 0); }} />;

  const it = w.items[idx];
  if (!it) return null;
  const ex = exerciseFor(it);
  const itemSets: SetEntry[] = sets[it.key] ?? [];
  const done = completedSets(sets);
  const total = totalSets(sets);
  const exerciseDone = itemSets.every((s) => s.done);
  const minutes = () => Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));

  const patchSet = (i: number, patch: Partial<SetEntry>) =>
    setSets((s) => ({ ...s, [it.key]: (s[it.key] ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  const toggle = (i: number) => {
    if (itemSets[i]?.done) return patchSet(i, { done: false });
    if (work?.key === it.key && work.set === i) setWork(null);
    complete(it.key, i);
  };

  const block = blockAt(w.items, idx);
  const inBlock = block.items.length > 1;
  const circuit = it.blockStyle === "circuit";
  const targets = setTargets(it);
  const hasKg = targets.some((t) => t.kg > 0);
  const showKg = (raw: string | number) => { const n = Number(String(raw).replace(",", ".")); return Number.isFinite(n) ? u.w(n) : raw; };
  const workSecs = timedSeconds(it.reps);
  const round = itemSets.filter((s) => s.done).length + 1;

  const allDone = done >= total;
  hfCmd.current = (c) => {
    const say = voice.say;
    switch (c.kind) {
      case "done": {
        if (work) { setWork(null); complete(work.key, work.set); say("Logged."); return; }
        const n = itemSets.findIndex((x) => !x.done);
        if (n < 0) { say(next ? `All sets done. Say next for ${exerciseFor(next).name}.` : "All sets done. Say finish workout."); return; }
        const patch: Partial<SetEntry> = {};
        if (c.reps !== undefined) patch.reps = String(c.reps);
        if (c.kg !== undefined) patch.kg = String(u.toKg(c.kg));
        const kg = Number((patch.kg ?? itemSets[n]?.kg ?? "").replace(",", ".")) || 0;
        say(loggedLine(c.reps ?? (Number(itemSets[n]?.reps) || null), hasKg ? loadWords(kg) : null));
        complete(it.key, n, patch);
        if (allDone || done + 1 >= total) say("That's every set. Say finish workout when you're ready.");
        return;
      }
      case "start": {
        const n = itemSets.findIndex((x) => !x.done);
        if (workSecs && n >= 0 && !work) { setRest(null); setWork({ key: it.key, set: n, left: workSecs, total: workSecs }); }
        else if (rest) setRest(null);
        else say("Say done when you finish the set.");
        return;
      }
      case "restMore":
        if (rest) { setRest((r) => r && { left: r.left + c.seconds, total: Math.max(r.total, r.left + c.seconds) }); say(`Added ${c.seconds} seconds.`); }
        else say("You're not resting right now.");
        return;
      case "skipRest":
        if (rest) setRest(null);
        else say("No rest running.");
        return;
      case "next":
        if (next) { setRest(null); goTo(idx + 1); }
        else say("This is the last exercise. Say finish workout when you're done.");
        return;
      case "back":
        if (idx > 0) { setRest(null); goTo(idx - 1); }
        else say("This is the first exercise.");
        return;
      case "repeat": {
        if (rest) { say(`${rest.left} seconds of rest left.`); return; }
        const sp = spokenSetAt(idx);
        if (sp) say(introLine(sp, it.note));
        return;
      }
      case "cues": say(cuesLine(ex.name, ex.cues)); return;
      case "finish":
        setRest(null); setWork(null); setLocked(false);
        say("Workout complete. Great work. Take your phone out to see your summary.");
        setFinishing(true);
        return;
      case "stop":
        setHf(false); setLocked(false);
        say("Hands-free off.");
        return;
    }
  };
  const startHandsFree = () => {
    const sp = spokenSetAt(idx);
    setHf(true);
    setLocked(true);
    voice.say(`Hands-free on. Put your phone away. ${VOICE_HELP}`, { interrupt: true });
    if (sp && !rest) voice.say(introLine(sp, it.note));
  };

  if (finishing) return <Finish workout={w} sets={sets} history={history} readiness={readiness} comments={comments} minutes={minutes} extra={!!workout} onDone={onDone} />;

  // The plate calculator opens on the next set still to do.
  const nextSet = itemSets.find((s) => !s.done) ?? itemSets.at(-1);
  const plateKg = Number(nextSet?.kg.replace(",", ".")) || it.kg;
  // Last time's figure, shown small on every set row so it's in view while choosing the weight.
  const prev = previousShort(u.kt(it.lastTime));

  const next = w.items[idx + 1];
  const hero = HERO_IMAGES[heroForExercise(ex)];
  // The next exercise's clip starts loading now, so moving on shows it straight away.
  const nextClip = next ? exerciseFor(next).video?.src : undefined;
  return (
    <div className="shell">
      <main className="main" style={{ paddingBottom: rest || work ? 180 : 110 }}>
        <div className={`pl-hero${ex.video ? " has-clip" : ""}`} {...heroSwipe}>
          {/* Keyed by exercise: each one gets its own fresh picture that fades in, never the last clip's frame or another athlete's loop. */}
          <div className={`pl-media${ex.video ? " clip" : ""}`} key={ex.id}>
            {ex.video ? <DemoClip src={ex.video.src} poster={ex.video.poster} label={`${ex.name} demonstration`} /> : <HeroBackdrop art={hero} still />}
          </div>
          {nextClip && <video className="pl-preload" src={nextClip} muted playsInline preload="auto" aria-hidden="true" />}
          <div className="bar-top">
            <button className="gbtn round" onClick={onExit} aria-label="Exit workout"><Icons.close width={18} height={18} /></button>
            <button className="gpill dim num pl-ov" onClick={() => setOverview(true)} aria-label={`${done} of ${total} sets done, exercise ${idx + 1} of ${w.items.length}. Open the workout overview`}><Icons.select width={13} height={13} /> {done}/{total} sets · {idx + 1} of {w.items.length}</button>
            {voice.supported.speak && <button className={`gbtn round${hf ? " on" : ""}`} onClick={() => (hf ? setLocked(true) : startHandsFree())} aria-label={hf ? "Hands-free on: lock for pocket" : "Start hands-free"}><Icons.headphones width={18} height={18} /></button>}
            <span className="gpill dim">{inBlock ? `${blockLabel(block.items)} · ${it.group}` : `Block ${it.group}`}</span>
          </div>
          {/* With a demo clip the video stays clean and whole; name and muscles sit in the card below. */}
          {!ex.video && (
            <div className="bar-bot">
              <h1 className="h1">{ex.name}</h1>
              {ex.youtubeId && <button className="gpill" style={{ marginTop: 8, alignSelf: "flex-start" }} onClick={() => setWatching(true)}><Icons.play width={13} height={13} /> Watch demo</button>}
            </div>
          )}
          <div className="pl-prog"><div style={{ width: `${(done / total) * 100}%` }} /></div>
        </div>
        {hf && !locked && (
          <div className="hf-bar">
            <span><Icons.headphones width={15} height={15} /> Hands-free on</span>
            <button className="link" onClick={() => setLocked(true)}>Lock for pocket</button>
            <button className="link" onClick={() => { setHf(false); voice.say("Hands-free off.", { interrupt: true }); }}>Turn off</button>
          </div>
        )}
        <ExerciseAbout ex={ex} showName={!!ex.video} onMore={() => setAbout(true)} />
        <div className="tiles tn-tiles mid">
          <div className="tile mid"><b>{Math.min(itemSets.filter((x) => x.done).length + 1, it.sets)}<small> / {it.sets}</small></b><span>{circuit ? "Round" : "Set"}</span></div>
          <div className="tile mid"><b>{workSecs ? `${workSecs}s` : (nextSet?.reps || it.reps)}</b><span>{workSecs ? "Work" : distanceMetres(it.reps) ? "Metres" : "Reps"}</span></div>
          <div className="tile mid"><b>{hasKg ? showKg(nextSet?.kg || it.kg) : "BW"}{hasKg && <small> {u.weight}</small>}</b><span>{hasKg ? "Weight" : "Bodyweight"}</span></div>
        </div>
        {usesPlates(ex) && plateKg > 0 && <PlateStrip exercise={ex} kg={plateKg} barKg={barKg[ex.id] ?? defaultBarFor(ex)} onOpen={() => setPlates(true)} />}
        <div>
          <div className="small num">
            {circuit ? `Round ${Math.min(round, it.sets)} of ${it.sets} · ${it.reps}` : `Target ${it.sets}×${it.setPlan ? targets.map((t) => t.reps).join("/") : it.reps}`}
            {it.kg ? ` @ ${it.setPlan ? `up to ${u.w(Math.max(...targets.map((t) => t.kg)))}` : u.w(it.kg)} ${u.weight}` : ""} · RPE {it.rpe} · rest {it.restSeconds ? formatRest(it.restSeconds) : inBlock ? "none, next station" : "none, go to next"}
          </div>
          {inBlock && (
            <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              {block.items.map((b) => <span key={b.key} className={`chip ${b.key === it.key ? "on" : ""}`}>{b.group} {exerciseFor(b).name}</span>)}
            </div>
          )}
          <div className="pl-chips">
            <button className="pl-chip" style={{ "--tint": "var(--viz-2)" } as CSSProperties} onClick={() => setAbout(true)}><Icons.figure />Anatomy and how-to</button>
            <button className={`pl-chip ${showCues ? "on" : ""}`} aria-pressed={showCues} style={{ "--tint": "var(--viz-1)" } as CSSProperties} onClick={() => setShowCues(!showCues)}><Icons.info />{showCues ? "Hide cues" : "Cues"}</button>
            {usesPlates(ex) && it.kg > 0 && <button className="pl-chip" style={{ "--tint": "var(--viz-3)" } as CSSProperties} onClick={() => setPlates(true)}><Icons.plates />Plate calculator</button>}
            <button className="pl-chip" style={{ "--tint": "var(--act)" } as CSSProperties} onClick={() => setFilming(true)}><Icons.video />{filmed[ex.id] ? "Video sent · film another" : "Film my form"}</button>
            <button className="pl-chip" style={{ "--tint": "var(--viz-4)" } as CSSProperties} onClick={() => setCommenting(true)}><Icons.chat />{comments.some((c) => c.exerciseId === ex.id) ? "Comment sent · add another" : "Comment"}</button>
          </div>
          {showCues && <ol className="small" style={{ margin: "6px 0 0", paddingLeft: 20 }}>{ex.cues.map((c) => <li key={c}>{c}</li>)}</ol>}
        </div>
        {it.note && <div className="coach-note"><span className="tiny">From your coach</span>{it.note}</div>}
        <Tint tint="var(--gold)" className="pl-last">
          <span className="tn-ico"><Icons.clock /></span>
          <div className="small">Last time <b className="num" style={{ color: "var(--text)" }}>{u.kt(it.lastTime)}</b></div>
        </Tint>
        <div className="pl-sets">
          <div className="pl-sets-head">
            {[circuit ? "Rnd" : "Set", hasKg ? u.weight : "—", workSecs ? "Secs" : distanceMetres(it.reps) ? "Metres" : "Reps", "Target", ""].map((h, i) => <span key={i}>{h}</span>)}
          </div>
          {itemSets.map((s, i) => (
            <SwipeRow key={i} right={{ label: s.done ? "Undo" : "Done", tone: s.done ? "var(--text3)" : "var(--good)", icon: <Icons.check strokeWidth={2.4} />, onAct: () => toggle(i) }}>
              <div className={`pl-set ${s.done ? "done" : i === itemSets.findIndex((x) => !x.done) ? "next" : ""}`}>
                <span className="pl-no">{i + 1}</span>
                {hasKg ? (
                  <WeightWheel id={`pk-${it.key}-${i}`} className="cell" title={`Set ${i + 1} weight`} min={0} max={400} step={0.25} fallback={targets[i]?.kg || it.kg || 20} value={s.kg} onChange={(v) => patchSet(i, { kg: v })} />
                ) : (
                  <span className="tiny" style={{ textAlign: "center" }}>BW</span>
                )}
                <WheelInput id={`pr-${it.key}-${i}`} className="cell" title={`Set ${i + 1} ${workSecs ? "seconds" : distanceMetres(it.reps) ? "metres" : "reps"}`} unit={workSecs ? "s" : distanceMetres(it.reps) ? "m" : "reps"} min={0} max={distanceMetres(it.reps) ? 5000 : workSecs ? 600 : 100} step={distanceMetres(it.reps) ? 10 : workSecs ? 5 : 1} fallback={Number(targets[i]?.reps ?? it.reps) || 8} value={s.reps} onChange={(v) => patchSet(i, { reps: v })} />
                <span className="num tiny pl-tgt" style={{ textAlign: "center" }}>{targets[i]?.reps ?? it.reps}{it.setPlan && targets[i]?.kg ? <><br />{u.fw(targets[i]?.kg ?? 0)}</> : null}{prev && <small className="pl-prev" title={`Last time: ${u.kt(it.lastTime)}`}>last {prev}</small>}</span>
                <button className={`tick ${s.done ? "on" : ""}`} onClick={() => toggle(i)} aria-label={`Complete set ${i + 1}`}><Icons.check width={20} height={20} strokeWidth={2.25} /></button>
              </div>
            </SwipeRow>
          ))}
          <SwipeTip id="player">Swipe a set right to tick it. Swipe the photo left or right to change exercise.</SwipeTip>
        </div>
        {workSecs && !exerciseDone && (
          <button className="btn act block" style={{ minHeight: 52 }} disabled={!!work} onClick={() => { const n = itemSets.findIndex((s) => !s.done); if (n >= 0) setWork({ key: it.key, set: n, left: workSecs, total: workSecs }); setRest(null); }}>
            {work ? "Working…" : `Start ${workSecs} s`}
          </button>
        )}
        {isPersonalBest(it, itemSets, history.bestKg) && (
          <div className="card" style={{ background: "var(--act-soft)", borderColor: "var(--act)", padding: "10px 12px" }}><b style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Icons.trophy width={16} height={16} style={{ color: "var(--act)" }} />New personal best</b> <span className="small">on {ex.name}</span></div>
        )}
        {exerciseDone && (
          <div className="card">
            <h3 className="h3" style={{ marginBottom: 8 }}>How hard was that? (RPE)</h3>
            <div className="rpe">{RPE_SCALE.map((n) => <button key={n} className={rpe[it.key] === n ? "on" : ""} onClick={() => setRpe((r) => ({ ...r, [it.key]: n }))}>{n}</button>)}</div>
          </div>
        )}
      </main>
      {commenting && (
        <ExerciseCommentSheet
          exerciseId={ex.id}
          exercise={ex.name}
          set={itemSets.some((x) => x.done) ? Math.min(itemSets.filter((x) => x.done).length, it.sets) : null}
          onClose={() => setCommenting(false)}
          onSent={(c) => { setComments((l) => [...l, c]); setCommenting(false); }}
        />
      )}
      {watching && ex.youtubeId && (
        <Sheet onClose={() => setWatching(false)} label={`${ex.name} demo`}>
          <div className="h3">{ex.name}</div>
          <YoutubePlayer id={ex.youtubeId} title={ex.name} />
          <button className="btn ghost block" onClick={() => setWatching(false)}>Back to my set</button>
        </Sheet>
      )}
      {about && <ExerciseInfoSheet exercise={ex} video={false} onClose={() => setAbout(false)} />}
      {overview && <WorkoutOverviewSheet workout={w} sets={sets} current={idx} onPick={(i) => { setOverview(false); goTo(i); window.scrollTo(0, 0); }} onClose={() => setOverview(false)} />}
      {filming && <FormCheckSheet exerciseId={ex.id} exercise={ex.name} onClose={() => setFilming(false)} onSent={() => { setFilming(false); setFilmed((f) => ({ ...f, [ex.id]: true })); }} />}
      {plates && (
        <PlateCalculator exercise={ex} kg={plateKg} barKg={barKg[ex.id] ?? defaultBarFor(ex)} setBarKg={(kg) => setBarKg((b) => ({ ...b, [ex.id]: kg }))} onClose={() => setPlates(false)} />
      )}
      {work && (
        <div className="rest rest-lq" role="timer" aria-live="polite" aria-label={`Work, ${formatRest(work.left)} left`}>
          <LiquidPill value={work.left} max={work.total} colour="var(--act)" size="lg" label="Work time left">
            <span className="rest-k">Work · {exerciseFor(w.items.find((x) => x.key === work.key) ?? it).name}</span><Rolling text={formatRest(work.left)} className="rest-t" />
          </LiquidPill>
          <div className="rest-btns">
            <button className="btn sm rest-b" onClick={() => setWork(null)}>Stop</button>
            <button className="btn act sm" onClick={() => setWork((x) => x && { ...x, left: 0 })}>Done</button>
          </div>
        </div>
      )}
      {hf && locked && (() => {
        const sp = spokenSetAt(idx);
        return (
          <PocketLock
            view={{
              exercise: ex.name,
              line: sp ? `${sp.circuit ? "Round" : "Set"} ${sp.set} of ${sp.sets} · ${u.kt(spokenTarget(sp.reps))}${hasKg && sp.load ? ` · ${u.fw(Number(String(itemSets[sp.set - 1]?.kg ?? "").replace(",", ".")) || targets[sp.set - 1]?.kg || it.kg)}` : ""}` : "",
              timer: work ? { label: "Work", left: work.left } : rest ? { label: "Rest", left: rest.left } : null,
              progress: `${done}/${total} sets`,
            }}
            heard={voice.heard}
            listening={voice.listening}
            micProblem={voice.micProblem ? "Mic blocked" : !voice.supported.listen ? "Voice commands not available in this browser" : null}
            onUnlock={() => setLocked(false)}
          />
        );
      })()}
      {rest && !work && (
        <div className="rest rest-lq" role="timer" aria-live="polite" aria-label={`Rest, ${formatRest(rest.left)} left`}>
          <LiquidPill value={rest.left} max={rest.total} size="lg" label="Rest time left">
            <span className="rest-k">Rest</span><Rolling text={formatRest(rest.left)} className="rest-t" />
          </LiquidPill>
          <div className="rest-btns">
            <button className="btn sm rest-b" onClick={() => setRest((r) => r && { left: r.left + 30, total: Math.max(r.total, r.left + 30) })}>+30 s</button>
            <button className="btn act sm" onClick={() => setRest(null)}>Skip</button>
          </div>
        </div>
      )}
      <nav className="navbar" aria-label="Workout">
        <button className="btn ghost" style={{ flex: 1 }} disabled={idx === 0} onClick={() => goTo(idx - 1)}><Icons.back width={18} height={18} /> Back</button>
        {next ? (
          <button className={`btn ${exerciseDone ? "act" : "ghost"}`} style={{ flex: 2 }} onClick={() => { goTo(idx + 1); window.scrollTo(0, 0); }}>Next: {exerciseFor(next).name}</button>
        ) : (
          <button className="btn act" style={{ flex: 2 }} onClick={() => { setRest(null); setFinishing(true); }}>Finish workout</button>
        )}
      </nav>
    </div>
  );
}

function Finish({ workout: w, sets, history, readiness, comments, minutes, extra, onDone }: { workout: Workout; extra?: boolean; sets: SessionSets; history: TrainingHistory; readiness: Readiness | null; comments: ExerciseComment[]; minutes: () => number; onDone: () => void }) {
  const store = useStore();
  const u = useUnits();
  const { clientName, coachName } = useAppInfo();
  const dashOn = useFeatures()("dash");
  const [sessionRpe, setSessionRpe] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [sharing, setSharing] = useState(false);
  const [posting, setPosting] = useState(false);
  const team = useTeamApi();
  const toStrava = useStravaPost();
  const [strava, setStrava] = useState<"idle" | "sending" | "sent" | string>("idle");
  const sendToStrava = () => {
    if (!toStrava) return;
    setStrava("sending");
    toStrava(stravaStrengthPost(w, sets, mins, coachName)).then(() => setStrava("sent"), (e: unknown) => setStrava(e instanceof Error ? e.message : "Strava didn't take it. Try again."));
  };
  // "You lifted three cars" comes first when today's total is at least one car; Continue opens the summary.
  const [cars] = useState(() => carsLifted(sessionVolume(sets)));
  // A new personal best comes first, on its photo; then the cars; then the summary.
  const [best] = useState(() => bestMoment(buildSummary(w, sets, minutes(), history).bests));
  const [step, setStep] = useState<"best" | "cars" | "summary">(best ? "best" : cars ? "cars" : "summary");
  // Freeze the duration when the summary opens, so time spent here doesn't count as training.
  const [mins] = useState(minutes);
  const volume = sessionVolume(sets);
  const prs = countPersonalBests(w, sets, history.bestKg);
  const count = completedSets(sets);
  const summary = useMemo(() => ({ ...buildSummary(w, sets, mins, history), ...(readiness ? { readiness } : {}), ...(comments.length ? { comments } : {}) }), [w, sets, mins, history, readiness, comments]);
  const save = () => {
    if (sessionRpe === null) return;
    const log: SessionLog = { workoutName: w.name, sets: count, volumeKg: volume, minutes: mins, rpe: sessionRpe, prs, summary, ...(note.trim() ? { note: note.trim() } : {}) };
    store.finishSession(log, sets, extra ? w : undefined);
    // The coach gets the summary straight away in the message thread too.
    store.sendMessage("client", summaryMessage(log));
    onDone();
  };
  const shareSheet = sharing && <ShareWorkout data={shareCardData(summary, { workoutName: w.name, volumeKg: volume, sets: count, minutes: mins }, coachName)} onClose={() => setSharing(false)} />;
  if (best && step === "best") {
    const ex = EXERCISES.find((e) => e.id === best.exerciseId);
    const art = HERO_IMAGES[ex ? heroForExercise(ex) : "dumbbell"];
    return (
      <div className="shell">
        <Celebrate big />
        <BestMoment moment={best} photo={{ src: art.src, focus: art.focus, alt: art.alt }} onShare={() => setSharing(true)} onContinue={() => setStep(cars ? "cars" : "summary")} />
        {shareSheet}
      </div>
    );
  }
  if (cars && step === "cars") {
    return (
      <div className="shell">
        <main className="main" style={{ paddingBottom: 24, minHeight: "100dvh" }}>
          <Celebrate big />
          <CarsMoment eyebrow={`Session done · ${w.name}`} cars={cars} totalKg={volume} vsLastKg={summary.vsLast?.volumeKg ?? null} vsLastLabel={w.name} top={topSet(w, sets)} onShare={() => setSharing(true)} onContinue={() => setStep("summary")} />
        </main>
        {shareSheet}
      </div>
    );
  }
  return (
    <div className="shell">
      <main className="main" style={{ paddingBottom: 40 }}>
        {step === "summary" && !best && !cars && <Celebrate big={prs > 0} />}
        <div className="eyebrow" style={{ color: "var(--good)" }}>Workout complete{prs > 0 ? ` · ${prs} personal best${prs > 1 ? "s" : ""}` : ""}</div>
        <h1 className="h1">Nice work, {clientName.split(" ")[0]}.</h1>
        {dashOn && <div className="dash-done"><DashClip clip={prs > 0 ? "cheer" : "flex"} label={prs > 0 ? "Dash jumps for your new best" : "Dash flexes: workout done"} /><span>{prs > 0 ? "Dash saw that new best." : "Dash and you, done for today."}</span></div>}
        <MetricRows>
          <MetricRow icon="check" tint="var(--viz-3)" value={<CountUp value={count} />} label={`Sets · ${summary.totalReps ?? 0} reps`} />
          <MetricRow icon="plates" tint="var(--viz-2)" value={<CountUp value={u.w(volume, 0)} duration={1400} />} unit={` ${u.weight}`} label="Lifted" status={prs > 0 ? { tone: "good", label: `${prs} PB${prs > 1 ? "s" : ""}` } : undefined} />
          <MetricRow icon="clock" tint="var(--viz-1)" value={<CountUp value={mins} />} unit=" min" label="Time" />
        </MetricRows>
        <WorkoutSummaryCard summary={summary} />
        <button className="btn ghost block" style={{ minHeight: 48 }} onClick={() => setSharing(true)}><Icons.camera width={18} height={18} /> Share with a photo</button>
        {team && <button className="btn ghost block" style={{ minHeight: 48 }} onClick={() => setPosting(true)}><Icons.five width={18} height={18} /> Post to your team</button>}
        {toStrava && (
          <>
            <button className={`btn ghost block strava-send ${strava === "sent" ? "sent" : ""}`} style={{ minHeight: 48 }} disabled={strava === "sending" || strava === "sent"} onClick={sendToStrava}>
              {strava === "sent" ? <><Icons.check width={18} height={18} /> On your Strava</> : <><Icons.share width={18} height={18} /> {strava === "sending" ? "Sending to Strava…" : "Send to Strava"}</>}
            </button>
            <div className="tiny" style={{ textAlign: "center", marginTop: -4, color: strava !== "idle" && strava !== "sending" && strava !== "sent" ? "var(--warn)" : undefined }}>
              {strava !== "idle" && strava !== "sending" && strava !== "sent" ? strava : strava === "sent" ? `Posted as a strength session, credited to ${coachName}.` : `Posts as a strength session, with each exercise and “Programme by ${coachName}”.`}
            </div>
          </>
        )}
        <Tint tint="var(--act)">
          <div className="tn-head"><span className="tn-ico"><Icons.energy /></span><h3 className="h3">How hard was the whole session?</h3></div>
          <div className="rpe">{RPE_SCALE.map((n) => <button key={n} className={sessionRpe === n ? "on" : ""} onClick={() => setSessionRpe(n)}>{n}</button>)}</div>
          <div className="tiny">6 = easy, 10 = maximal</div>
        </Tint>
        <input id="sessionnote" className="field" placeholder={`Note for ${coachName} (optional)`} value={note} onChange={(e) => setNote(e.target.value)} />
        <SwipeStart solid label={`Swipe to send to ${coachName}`} disabled={sessionRpe === null} onStart={save} />
        <div className="tiny" style={{ textAlign: "center" }}>{sessionRpe === null ? "Pick how hard it was first." : `${coachName} gets this summary as soon as you send it.`}</div>
      </main>
      {posting && <PostToTeam draft={workoutDraft({ workoutName: w.name, sets: count, minutes: mins, prs })} onClose={() => setPosting(false)} />}
      {shareSheet}
    </div>
  );
}

/**
 * Under the video in the workout: the exercise name, the muscles it works (target first, on a small body map)
 * and the first steps of how to do it. "Full how-to" opens the whole exercise card.
 */
function ExerciseAbout({ ex, showName, onMore }: { ex: ReturnType<typeof exerciseFor>; showName: boolean; onMore: () => void }) {
  const [primary, ...also] = ex.muscles;
  const steps = (ex.steps?.length ? ex.steps : ex.cues).slice(0, 3);
  return (
    <section className="pl-about" aria-label={`About ${ex.name}`}>
      <div className="pl-about-top">
        <div className="pl-about-txt">
          {showName && <h1 className="h1 pl-about-name">{ex.name}</h1>}
          {primary && (
            <div className="pl-musc">
              <span className="pl-m on"><i />{primary}</span>
              {also.map((m) => <span key={m} className="pl-m">{m}</span>)}
            </div>
          )}
        </div>
        {primary && <div className="pl-about-map" aria-hidden="true"><MuscleMap lit={muscleHighlights(ex.muscles)} /></div>}
      </div>
      {ex.description && <p className="small pl-about-desc">{ex.description}</p>}
      {steps.length > 0 && (
        <ol className="pl-steps">
          {steps.map((st, i) => <li key={st}><b>{i + 1}</b><span>{st}</span></li>)}
        </ol>
      )}
      <button className="link pl-about-more" onClick={onMore}>Full how-to and anatomy</button>
    </section>
  );
}
