import { dashBedClip, dashStepsClip, dashWin, bedtimeGoal, clockLabel, clockMinutes, eveningProgress, formatMl, habitDays, habitStreak, habitsOn, isDone, localDate, stepsGoal, waterGoalMl, waterOn, type Habit, type RecoveryDay } from "@apex/core";
import { useEffect, useRef, useState } from "react";
import { Celebrate, DashHabitTile, dashPop, HabitDays, Icons, LiquidTile, NightTile, StepsTile } from "@apex/ui";
import { useFeatures } from "../../data/features";
import { useAppInfo } from "../../app/AppContext";
import { HabitIcon, LifestyleStatus, daysText } from "../../app/LifestyleParts";
import { useActivitiesIfAny } from "../../data/ActivityContext";
import { useLifestyle, useLifestyleStore } from "../../data/LifestyleContext";
import { WaterIcon, WaterTracker } from "./Water";

/** Today's habits with a tick each. `compact` is the card on Today. */
export function HabitList({ compact = false }: { compact?: boolean }) {
  const store = useLifestyleStore();
  const s = useLifestyle();
  const today = localDate(new Date());
  const due = habitsOn(s.habits, today);
  // What the watch or ring measured: today's steps, and the night that ended this morning.
  const day = useActivitiesIfAny().recovery.find((d) => d.date === today);
  useAutoTicks(due, day, today);
  // Ticks once a minute so the bedtime tile keeps filling through the evening.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(id); }, []);
  // Ticking the last habit of the day earns a short burst of confetti.
  const [party, setParty] = useState(0);
  const dash = useFeatures()("dash");
  if (!due.length) return null;
  const left = due.filter((h) => !isDone(s.ticks, h.id, today)).length;
  const tick = (id: string, done: boolean) => {
    store.setHabitDone(id, today, !done);
    if (!done && left === 1) setParty((n) => n + 1);
    if (!done && dash) { const w = dashWin(left === 1 ? "habits-all" : "habit"); dashPop(w.clip, w.line); }
  };
  return (
    <div className="card flat list">
      {party > 0 && <Celebrate key={party} />}
      {due.map((h) => {
        const done = isDone(s.ticks, h.id, today);
        const streak = habitStreak(h, s.ticks, today);
        return (
          <div key={h.id} className="hb-row">
            {h.kind === "water" && s.waterReady ? <WaterIcon />
              : dash && h.kind === "steps" ? <DashHabitTile clip={dashStepsClip((day?.steps ?? 0) / stepsGoal(h.title), done)} pct={done ? 1 : (day?.steps ?? 0) / stepsGoal(h.title)} label={done ? "Dash is flexing: steps done" : day?.steps != null ? `Dash is walking with you: ${day.steps.toLocaleString("en-GB")} steps today` : "Dash is waiting for your first steps"} />
              : dash && h.kind === "sleep" ? <DashHabitTile clip={dashBedClip(done)} label={done ? "Dash is tucked up in bed" : "Dash is getting sleepy"} pct={done ? undefined : eveningProgress(clockMinutes(new Date(now).toISOString()), bedtimeGoal(h.title))} />
              : h.kind === "steps" ? <StepsTile pct={done ? 1 : (day?.steps ?? 0) / stepsGoal(h.title)} label={day?.steps != null ? `${day.steps.toLocaleString("en-GB")} steps today` : h.title} />
              : h.kind === "sleep" ? <NightTile done={done} pct={eveningProgress(clockMinutes(new Date(now).toISOString()), bedtimeGoal(h.title))} label={h.title} />
              : <HabitIcon kind={h.kind} />}
            <div className="grow">
              <div className="h3">{compact ? <span className={`hb-strike ${done ? "on" : ""}`}>{h.title}</span> : h.title}</div>
              <div className="tiny">{h.kind === "water" && s.waterReady && !done ? `${formatMl(waterOn(s.water, today))} of ${formatMl(waterGoalMl(h.title))}` : !done && measured(h, day) ? measured(h, day) : streak > 0 ? <><Icons.flame width={12} height={12} style={{ verticalAlign: -2, color: "var(--act)" }} /> {streak} day{streak === 1 ? "" : "s"} in a row</> : compact ? "Not started" : daysText(h.days)}</div>
            </div>
            <button className={`tick ${done ? "on" : ""}`} aria-pressed={done} aria-label={`${h.title}: ${done ? "done" : "not done"}`} onClick={() => tick(h.id, done)}>
              {done && <Icons.check width={20} height={20} strokeWidth={2.5} />}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Habits() {
  const s = useLifestyle();
  const { coachName } = useAppInfo();
  const today = localDate(new Date());
  const due = habitsOn(s.habits, today);
  const done = due.filter((h) => isDone(s.ticks, h.id, today)).length;
  const status = <LifestyleStatus state={s} />;
  return (
    <>
      <div className="stack" style={{ gap: 12 }}>
        <div><div className="eyebrow">Habits</div><h1 className="h1">{due.length ? `${done} of ${due.length} today` : "Your habits"}</h1></div>
        {due.length > 0 && <LiquidTile title="Today." sub={done === due.length ? "All done" : `${due.length - done} to go`} value={Math.round((done / due.length) * 100)} max={100} label={`${done} of ${due.length} habits done today`} />}
      </div>
      {s.status !== "ready" ? status : !s.habits.length ? (
        <div className="card small">No habits yet. {coachName} will add a few small daily ones, like water or steps. They'll show up here and on Today.</div>
      ) : (
        <>
          <WaterTracker />
          {due.length ? <HabitList /> : <div className="card small">Nothing due today. Enjoy the day off.</div>}
          <div className="card">
            <div className="sect" style={{ marginBottom: 10 }}><h3 className="h3">Last 7 days</h3></div>
            <HabitDays days={habitDays(s.habits, s.ticks, today)} today={today} />
          </div>
        </>
      )}
    </>
  );
}

/** The measured value behind a steps or bedtime habit, when a watch or ring sent one. */
function measured(h: Habit, day: RecoveryDay | undefined): string | null {
  if (h.kind === "steps" && day?.steps != null) return `${day.steps.toLocaleString("en-GB")} of ${stepsGoal(h.title).toLocaleString("en-GB")} steps`;
  if (h.kind === "sleep" && day?.bedtime) return `In bed ${clockLabel(clockMinutes(day.bedtime))} last night, goal ${clockLabel(bedtimeGoal(h.title))}`;
  return null;
}

/**
 * Ticks steps and bedtime habits by themselves when the watch shows they were met, like water does at its goal.
 * Each habit is ticked at most once a day this way, so unticking it by hand sticks.
 */
function useAutoTicks(due: Habit[], day: RecoveryDay | undefined, today: string) {
  const store = useLifestyleStore();
  const s = useLifestyle();
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!day) return;
    for (const h of due) {
      const key = `${h.id}:${today}`;
      if (tried.current.has(key) || isDone(s.ticks, h.id, today)) continue;
      const met = (h.kind === "steps" && day.steps != null && day.steps >= stepsGoal(h.title))
        || (h.kind === "sleep" && !!day.bedtime && clockMinutes(day.bedtime) <= bedtimeGoal(h.title));
      if (met) { tried.current.add(key); store.setHabitDone(h.id, today, true); }
    }
  }, [due, day, today, s.ticks, store]);
}
