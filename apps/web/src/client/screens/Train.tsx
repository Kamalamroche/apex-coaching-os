import { AREA_ART, HERO_IMAGES, filterLibrary, heroForWorkout, type BodyArea, type Exercise, type TrainingType, type Workout } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { BackLink, Bento, BentoCard, EditorialTitle, HeroBackdrop, HomeSect, Icons } from "@apex/ui";
import { useTrainingWeek } from "./Today";
import { useMemo, useRef, useState } from "react";
import { useStore } from "../../data/StoreContext";
import { Cardio } from "./Cardio";
import { WorkoutTimer } from "./WorkoutTimer";
import { PagePeek, useDashFrequency } from "../../app/DashParts";
import { ExerciseCard } from "./ExerciseCard";
import { DayPreviewSheet } from "./DayPreview";
import { ShelfList } from "../../app/CoachingParts";
import { useFeatures } from "../../data/features";
import { useAppInfo } from "../../app/AppContext";

const AREAS: ("All" | BodyArea)[] = ["All", "Legs", "Chest", "Back", "Shoulders", "Arms", "Core", "Full body"];
const TYPES: ("All" | TrainingType)[] = ["All", "Strength", "Accessory", "Power", "Plyometric", "Isometric", "Balance", "Core", "Mobility", "Stretching", "Yoga"];
const PAGE = 40;

export function Train({ start, startExtra, say }: { start: () => void; /** Start a session from the coach's shelf. */ startExtra?: (w: Workout) => void; say: (m: string) => void }) {
  const on = useFeatures();
  const { coachName } = useAppInfo();
  const store = useStore();
  const [mode, setMode] = useState<"strength" | "cardio" | "timer">("strength");
  const { workout, log, program, activeDay } = useApexState(store);
  const [area, setArea] = useState<(typeof AREAS)[number]>("All");
  const [type, setType] = useState<(typeof TYPES)[number]>("All");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState<Exercise | null>(null);
  /* Back from an exercise returns to the same spot in the list, not the top of the page. */
  const listY = useRef(0);
  const openExercise = (e: Exercise) => { listY.current = window.scrollY; setSelected(e); window.scrollTo(0, 0); };
  const closeExercise = () => { setSelected(null); requestAnimationFrame(() => window.scrollTo(0, listY.current)); };
  const list = useMemo(() => filterLibrary({ query, area, type }), [query, area, type]);
  const refilter = (fn: () => void) => { fn(); setShown(PAGE); };
  const frequency = useDashFrequency();
  const tw = useTrainingWeek();
  const [preview, setPreview] = useState<number | null>(null);

  const modes = (
    <div className="chips hm-seg" role="tablist" aria-label="Training type">
      <button role="tab" aria-selected={mode === "strength"} className={`chip ${mode === "strength" ? "on" : ""}`} onClick={() => setMode("strength")}>Strength</button>
      <button role="tab" aria-selected={mode === "cardio"} className={`chip ${mode === "cardio" ? "on" : ""}`} onClick={() => setMode("cardio")}>Cardio</button>
      {on("timer") && <button role="tab" aria-selected={mode === "timer"} className={`chip ${mode === "timer" ? "on" : ""}`} onClick={() => setMode("timer")}>Timer</button>}
    </div>
  );
  if (mode === "cardio") return <>{modes}<Cardio say={say} /></>;
  if (mode === "timer" && on("timer")) return <>{modes}<WorkoutTimer /></>;
  if (selected) {
    return (
      <>
        <BackLink onClick={closeExercise}>Library</BackLink>
        <ExerciseCard exercise={selected} />
      </>
    );
  }
  // This week of the client's real program: the active day first to train, the rest planned.
  const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const week = program.days.filter((d) => d.week === workout.week).sort((a, b) => a.dayIndex - b.dayIndex);
  const schedule = week.length
    ? week.map((d) => ({ date: DAY[d.dayIndex] ?? "", name: d.name, day: d.key === activeDay ? workout : d as Workout, state: (d.key === activeDay ? (log ? "done" : "today") : "next") as "today" | "done" | "next" }))
    : [{ date: "Today", name: workout.name, day: workout, state: (log ? "done" : "today") as "today" | "done" | "next" }];
  const shownDay = preview !== null ? schedule[preview] : undefined;
  const todayIndex = (new Date().getDay() + 6) % 7;
  const plannedToday = week.length ? week.some((d) => d.dayIndex === todayIndex) : workout.items.length > 0;
  return (
    <>
      {modes}
      <PagePeek page="train" trainedToday={!!log} plannedToday={plannedToday} frequency={frequency} />
      <section className="hero cover short" aria-label="Your programme">
        <HeroBackdrop art={HERO_IMAGES[heroForWorkout(workout)]} word={null} />
        <div className="cv-title">
          <EditorialTitle as="h1" text={program.name || "Your programme"} caption={`Programme · week ${workout.week} of ${workout.ofWeeks}`} />
        </div>
        <div className="cv-weeks" role="img" aria-label={`Week ${workout.week} of ${workout.ofWeeks}`}>
          {Array.from({ length: workout.ofWeeks }, (_, k) => <i key={k} className={k < workout.week - 1 ? "done" : k === workout.week - 1 ? "now" : undefined} style={{ ["--i" as string]: k }} />)}
        </div>
        <div className="hero-body">
          <ul className="cv-list">
            {schedule.map((r, i) => (
              <li key={r.date + r.name} className={r.state} style={{ ["--i" as string]: i }}>
                <button className="grow cv-open" onClick={() => setPreview(i)} aria-label={`${r.date} ${r.name}: see the exercises`}><small>{r.date} · {r.day.items.length} exercises · {r.day.minutes} min</small><b>{r.name}</b></button>
                {r.state === "today" ? <button className="cv-go" onClick={start}><Icons.play width={14} height={14} /> Start</button> : r.state === "done" ? <span className="gpill dim"><Icons.check /> Done</span> : <small className="cv-plan">Planned</small>}
              </li>
            ))}
          </ul>
        </div>
      </section>
      {shownDay && <DayPreviewSheet workout={shownDay.day} when={shownDay.date} state={shownDay.state} onStart={() => { setPreview(null); start(); }} onClose={() => setPreview(null)} />}
      <HomeSect title="Your programme" />
      <Bento label="Your programme">
        {(() => {
          const ofWeeks = Math.max(1, workout.ofWeeks);
          const share = tw.planned ? Math.min(1, tw.done / tw.planned) : 0;
          const pct = Math.round(Math.min(1, (workout.week - 1 + share) / ofWeeks) * 100);
          return <BentoCard tone="sand" art="/home/kettlebell.webp" kicker="Programme" value={pct} unit="% done" sub={`Week ${workout.week} of ${ofWeeks}`} label={`Programme ${pct}% done`}>
            <span className="hm-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
          </BentoCard>;
        })()}
        <BentoCard tone="act" art="/home/flame.webp" kicker="This week" value={`${tw.done}/${tw.planned}`} sub={tw.done >= tw.planned && tw.planned ? "Week done. Brilliant" : "sessions done"} label={`${tw.done} of ${tw.planned} sessions done this week`} />
      </Bento>
      {startExtra && on("shelf") && <ShelfList coachName={coachName} onStart={startExtra} />}
      <section>
        <div className="sect"><h2 className="h2">Exercise library</h2><span className="tiny num">{list.length}</span></div>
        <div className="tr-areas" role="list" aria-label="Browse by body area">
          {AREAS.filter((a): a is BodyArea => a !== "All").map((a, i) => (
            <button key={a} role="listitem" className={`tr-area${area === a ? " on" : ""}`} style={{ ["--i" as string]: i }} aria-pressed={area === a}
              onClick={() => refilter(() => setArea(area === a ? "All" : a))}>
              <img src={AREA_ART[a].src} alt="" loading="lazy" decoding="async" />
              <b>{a}</b>
            </button>
          ))}
        </div>
        <input className="field" placeholder='Search: try "rdl", "glutes" or "band"' value={query} onChange={(e) => refilter(() => setQuery(e.target.value))} autoComplete="off" style={{ marginBottom: 10 }} />
        <div className="chips" style={{ marginBottom: 6 }}>
          {AREAS.map((c) => <button key={c} className={`chip ${area === c ? "on" : ""}`} onClick={() => refilter(() => setArea(c))}>{c}</button>)}
        </div>
        <div className="chips" style={{ marginBottom: 10 }}>
          {TYPES.map((c) => <button key={c} className={`chip ${type === c ? "on" : ""}`} onClick={() => refilter(() => setType(c))}>{c === "All" ? "All types" : c}</button>)}
        </div>
        <div className="card flat list">
          {list.length === 0 && <div className="li small">No movements match. Try another search or clear a filter.</div>}
          {list.slice(0, shown).map((e) => (
            <button key={e.id} className="li" onClick={() => openExercise(e)}>
              <div className="ava" style={{ borderRadius: 8, background: "var(--bg2)", color: "var(--text3)" }}><Icons.figure width={26} height={26} /></div>
              <div className="grow"><div className="h3">{e.name}</div><div className="small">{e.muscles.length ? e.muscles.join(", ") : e.type} · {e.equipment}</div></div>
            </button>
          ))}
        </div>
        {list.length > shown && <button className="btn ghost sm" style={{ marginTop: 10, width: "100%" }} onClick={() => setShown((n) => n + PAGE)}>Show more ({list.length - shown} left)</button>}
      </section>
    </>
  );
}
