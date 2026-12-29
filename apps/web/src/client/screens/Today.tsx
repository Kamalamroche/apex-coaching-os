import { HERO_IMAGES, WEEKDAY_NAMES, addDays, nextSession, shieldStreak, whenLabelFor, checkInDue, dashChatter, dashQuest, greeting, homeDay, dayRings, localDate, ringNudge, ringStreak, ringWeek, type RingInput, exerciseFor, heroForWorkout, newestFirst, shortDate, trainingWeek, type Exercise } from "@apex/core";
import { StoryAsk } from "./StoryAsk";
import { LiveFollow, LiveNowBanner } from "../../app/LiveParts";
import { AssessmentBanner } from "./Assessment";
import { useApexState } from "@apex/core/react";
import { Bento, BentoCard, Fold, MetricRow, MetricRows, DailyRings, EditorialTitle, HomeHeader, HomeSect, Icons, LevelRow, RingWeek, StreakCard, SwipeStart, Tint, HeroBackdrop, WaveCard, WeekPills, useUnits } from "@apex/ui";
import type { MoreView } from "./More";
import { useMemo, useState } from "react";
import { useActivitiesIfAny } from "../../data/ActivityContext";
import { useAppInfo, useStoreStatus } from "../../app/AppContext";
import { WorkoutSummaryCard } from "../../app/WorkoutSummary";
import { useLifestyle } from "../../data/LifestyleContext";
import { HabitList } from "./Habits";
import { AsPlannedSheet } from "./AsPlanned";
import { ExerciseInfoSheet } from "./ExerciseCard";
import { useFeatures } from "../../data/features";
import { TodayDash, useDashFrequency } from "../../app/DashParts";
import { useStore } from "../../data/StoreContext";
import { WeekStoryCard, WeekStoryViewer } from "./WeekStory";
import { FreshMilestone, LevelsSheet, useLevels } from "../../app/LevelParts";
import { TeamPeek } from "../../app/TeamParts";
import { PushPrompt } from "../../app/PushParts";
import { FirstWeek, useFirstWeek } from "../FirstWeek";
import { PlanChanged } from "../PlanChanged";
import { TodayTasks } from "../../app/CoachingParts";
import { ReviewPrompt } from "../Review";
import { HappinessPrompt } from "../Happiness";
import type { FirstWeekStepId } from "@apex/core";

const MOODS = ["Rough", "Low", "OK", "Good", "Great"];
/* Demo week pattern: the sample client trains Mon, Tue, Thu and Sat. */
const DEMO_PLANNED = [0, 1, 3, 5];

/** This week of training: days trained, planned and today, from the real history (the demo fills in its sample week). */
export function useTrainingWeek() {
  const store = useStore();
  const { mode } = useAppInfo();
  const { log, history, program } = useApexState(store);
  const day = localDate(new Date());
  return useMemo(() => {
    if (mode === "demo") {
      const base = trainingWeek({ today: day, sessions: [], plannedDays: DEMO_PLANNED, trainedToday: !!log });
      const days = base.days.map((d) => ({ ...d, trained: d.trained || (d.planned && d.day < day) }));
      return { ...base, days, done: days.filter((d) => d.trained).length };
    }
    return trainingWeek({ today: day, sessions: history.sessions ?? [], plannedDays: [...new Set(program.days.map((d) => d.dayIndex))], trainedToday: !!log });
  }, [mode, day, history.sessions, program.days, log]);
}

export function Today({ start, checkedIn, onCheckIn, openCheckIn, openIntake, openTeam, openMore, openChat, unread, go, say }: { start: () => void; checkedIn: boolean; onCheckIn: () => void; openCheckIn: () => void; openIntake: () => void; openTeam?: () => void; openMore?: (v: MoreView) => void; openChat?: () => void; unread?: boolean; go?: (id: FirstWeekStepId) => void; say?: (m: string) => void }) {
  const u = useUnits();
  const store = useStore();
  const { clientName, coachName } = useAppInfo();
  const { status } = useStoreStatus();
  const { workout: w, log, progress, history, program } = useApexState(store);
  const { activities } = useActivitiesIfAny();
  const [mood, setMood] = useState<number | null>(null);
  const [story, setStory] = useState(false);
  const [asPlanned, setAsPlanned] = useState(false);
  const [about, setAbout] = useState<Exercise | null>(null);
  const [levels, setLevels] = useState(false);
  const lv = useLevels();
  const life = useLifestyle();
  const on = useFeatures();
  const frequency = useDashFrequency();
  const firstWeek = useFirstWeek();
  const latest = newestFirst(progress.checkIns)[0];
  const due = checkInDue(latest?.submittedAt ?? null, progress.checkInDay);
  const totalSets = w.items.reduce((a, it) => a + it.sets, 0);
  const hero = HERO_IMAGES[heroForWorkout(w)];
  const day = localDate(new Date());
  const week = useTrainingWeek();
  const rings = useMemo(() => {
    const input: RingInput = { sessions: history.sessions ?? [], activities, habits: life.habits, ticks: life.ticks, water: life.water, food: life.food, targets: life.targets };
    const today = dayRings(input, day);
    const plain = ringStreak(input, day);
    // Shields: every 7 days earns one, a missed day spends one, so a long run survives a bad day.
    const sh = shieldStreak(Array.from({ length: 121 }, (_, n) => dayRings(input, addDays(day, n - 120)).some((r) => r.closed)));
    const streak = { ...plain, days: Math.max(plain.days, sh.days), best: Math.max(plain.best, sh.days), shields: sh.shields, atRisk: sh.atRisk };
    return { today, streak, week: ringWeek(input, day), nudge: ringNudge(today, streak.days) };
  }, [history.sessions, activities, life.habits, life.ticks, life.water, life.food, life.targets, day]);
  const home = useMemo(() => homeDay({ habits: life.habits, ticks: life.ticks, water: life.water, food: life.food, targets: life.targets }, day), [life.habits, life.ticks, life.water, life.food, life.targets, day]);
  const first = clientName.split(" ")[0] ?? clientName;
  const initials = clientName.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const litres = (ml: number) => `${Math.round(ml / 100) / 10}`.replace(/\.0$/, "");
  const ringLabels = rings.week.map((d) => (d.day === day ? "Today" : "MTWTFSS"[(new Date(`${d.day}T12:00:00`).getDay() + 6) % 7]!));
  const cover = status === "ready" && !log;
  const [following, setFollowing] = useState(false);
  const freshReply = latest?.coachReply && latest.reviewedAt && Date.now() - Date.parse(latest.reviewedAt) < 7 * 86400000 ? latest : null;
  return (
    <>
      <LiveNowBanner onJoin={() => setFollowing(true)} />
      {following && <LiveFollow onClose={() => setFollowing(false)} />}
      <AssessmentBanner />
      <StoryAsk say={say} />
      <HomeHeader hello={greeting(new Date().getHours())} name={first} date={week.todayLabel} initials={initials} unread={unread} onBell={openChat} />
      <WeekPills days={week.days} />
      {cover ? (
        <section className="hero cover" aria-label="Today's session">
          <HeroBackdrop art={hero} word={null} />
          <div className="cv-title">
            <EditorialTitle as="h1" text={w.name} caption={`Today · week ${w.week} of ${w.ofWeeks}`} />
          </div>
          <div className="hero-body">
            <div className="gpills">
              <span className="gpill num"><Icons.clock /> {w.minutes} min</span>
              <span className="gpill num">{w.items.length} exercises</span>
              <span className="gpill num">{totalSets} sets</span>
            </div>
            <SwipeStart label="Swipe to start" onStart={start} disabled={w.items.length === 0} />
          </div>
        </section>
      ) : null}


      {status === "loading" ? (
        <div className="card"><div className="small">Loading today's session…</div></div>
      ) : status === "no-program" ? (
        <div className="card"><h2 className="h2">No workout yet</h2><div className="small" style={{ marginTop: 4 }}>{coachName} is setting up your programme. It will appear here as soon as it's ready.</div></div>
      ) : !log ? (
        <>
          {!cover && <div className="hero">
            <HeroBackdrop art={hero} />
            <div className="hero-top">
              <span className="gpill dim caps">Week {w.week} of {w.ofWeeks}</span>
              <span className="gpill dim">Today's session</span>
            </div>
            <div className="hero-body">
              <EditorialTitle text={w.name} />
              <div className="gpills">
                <span className="gpill num"><Icons.clock /> {w.minutes} min</span>
                <span className="gpill num">{w.items.length} exercises</span>
                <span className="gpill num">{totalSets} sets</span>
              </div>
              <SwipeStart label="Swipe to start" onStart={start} disabled={w.items.length === 0} />
            </div>
          </div>}
          <Fold title="In this session" meta={`${w.items.length} exercises · ${totalSets} sets`}>
            <div className="tiny" style={{ marginBottom: 8 }}>Tap one for anatomy and how-to</div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
            {w.items.map((it) => (
              <li key={it.key}>
                <button className="row small td-ex" onClick={() => setAbout(exerciseFor(it))} aria-label={`${exerciseFor(it).name}: anatomy and how to do it`}>
                  <span className="grp" style={{ width: 28, fontSize: 11 }}>{it.group}</span>
                  <span style={{ color: "var(--text)", minWidth: 0 }}>{exerciseFor(it).name}{it.note && <span className="tiny" style={{ display: "block" }}>{it.note}</span>}</span>
                  <span className="num" style={{ marginLeft: "auto" }}>{it.sets}×{it.reps}{it.kg ? ` · ${u.fw(it.kg)}` : ""}</span>
                  <Icons.info width={15} height={15} aria-hidden="true" className="td-ex-i" />
                </button>
              </li>
            ))}
            </ul>
            {w.items.length > 0 && <button className="link ap-open" onClick={() => setAsPlanned(true)}>Already trained? Log it as planned</button>}
          </Fold>
          {about && <ExerciseInfoSheet exercise={about} onClose={() => setAbout(null)} />}
          {asPlanned && <AsPlannedSheet onClose={() => setAsPlanned(false)} onDone={() => { setAsPlanned(false); window.scrollTo(0, 0); say?.(`Session logged · ${coachName} can see it`); }} />}
        </>
      ) : (
        <>
          <Tint as="section" tint="var(--good)" aria-label="Done for today">
            <div className="tn-head">
              <span className="tn-ico"><Icons.check strokeWidth={2.4} /></span>
              <div style={{ minWidth: 0 }}><div className="tn-kick">Done for today</div><h2 className="h2" style={{ margin: "2px 0 0" }}>{log.workoutName}</h2></div>
            </div>
            <MetricRows>
              <MetricRow icon="check" tint="var(--viz-3)" value={log.sets} label={`Sets${log.summary?.totalReps ? ` · ${log.summary.totalReps} reps` : ""}`} />
              <MetricRow icon="plates" tint="var(--viz-2)" value={u.w(log.volumeKg, 0).toLocaleString("en-GB")} unit={` ${u.weight}`} label="Lifted" />
              <MetricRow icon="clock" tint="var(--viz-1)" value={log.minutes} unit=" min" label={`RPE ${log.rpe}`} status={log.prs ? { tone: "good", label: `${log.prs} PR${log.prs > 1 ? "s" : ""}` } : undefined} />
            </MetricRows>
          </Tint>
          {log.summary && <WorkoutSummaryCard summary={log.summary} compact />}
        </>
      )}

      {(log || status === "no-program" || w.items.length === 0) && <NextUp program={program.days} week={w.week} coachName={coachName} streak={on("rings") ? rings.streak.days : 0} />}

      <HomeSect title="Your day" link={openMore ? "Habits" : undefined} onLink={openMore ? () => openMore("habits") : undefined} />
      <Bento label="Your day">
        <WaveCard tall art="/home/water.webp" pct={home.water.pct} level={home.water.level} kicker="Water" value={home.water.ml} unit="ml" sub={`of ${litres(home.water.goal)} L today`} onOpen={openMore && on("habits") ? () => openMore("habits") : undefined} label={`Water: ${home.water.ml} of ${home.water.goal} ml. Open`} />
        {on("nutrition") && <BentoCard tone="sand" art="/home/bowl.webp" kicker="Food" label="Food today. Open nutrition"
          value={home.fuel?.proteinTarget ? home.fuel.proteinG : (home.fuel?.kcal ?? 0)} unit={home.fuel?.proteinTarget ? "g protein" : "kcal"}
          sub={home.fuel?.proteinTarget ? `of ${home.fuel.proteinTarget} g · ${home.fuel.kcal.toLocaleString("en-GB")} kcal` : home.fuel?.kcalTarget ? `of ${home.fuel.kcalTarget.toLocaleString("en-GB")} kcal` : home.fuel ? `${home.fuel.meals} meal${home.fuel.meals === 1 ? "" : "s"} logged` : "Log your first meal"}
          onOpen={openMore ? () => openMore("food") : undefined} />}
        {on("habits") && <BentoCard tone="sage" art="/home/habits.webp" kicker="Habits" label="Habits today. Open habits"
          value={home.habits.due ? `${home.habits.done}/${home.habits.due}` : "–"} sub={!home.habits.due ? "Nothing due today" : home.habits.done === home.habits.due ? "All done today" : `${home.habits.due - home.habits.done} to tick today`}
          onOpen={openMore ? () => openMore("habits") : undefined} />}
        {on("rings") && <StreakCard art="/home/flame.webp" days={rings.streak.days} best={rings.streak.best} shields={rings.streak.shields} week={rings.week.map((d, i) => ({ label: ringLabels[i] === "Today" ? "T" : ringLabels[i]!, closed: d.closed > 0, today: d.day === day }))} />}
        {due.due && <BentoCard wide tone="sky" art="/home/checkin.webp" kicker={`Weekly check-in · ${due.daysLate === 0 ? "due today" : due.daysLate === 1 ? "due yesterday" : `due ${WEEKDAY_NAMES[progress.checkInDay]}`}`}
          value={<span className="hm-title">Tell {coachName} how your week went</span>} sub="Weight, photos, sleep and a few words. Two minutes." onOpen={openCheckIn} label="Start your weekly check-in" />}
      </Bento>

      <TodayTasks coachName={coachName} say={say} />
      <PlanChanged />
      {go && <FirstWeek go={go} />}

      {life.status === "ready" && !life.intake && !(go && firstWeek.visible) && (
        <div className="card" style={{ borderColor: "color-mix(in srgb,var(--act) 40%,var(--line))" }}>
          <div className="eyebrow" style={{ color: "var(--act)" }}>Before you start</div>
          <h2 className="h2" style={{ marginTop: 6 }}>Tell {coachName} about you</h2>
          <div className="small" style={{ marginTop: 4 }}>A short health check, your goals and your training so far. About five minutes.</div>
          <button className="btn sec block" style={{ marginTop: 12 }} onClick={openIntake}>Start</button>
        </div>
      )}

      {on("habits") && life.habits.length > 0 && (
        <Fold title="Today's habits" meta={home.habits.due ? `${home.habits.done} of ${home.habits.due} done` : undefined}>
          <HabitList compact />
        </Fold>
      )}

      {due.due ? null : freshReply ? (
        <div className="card">
          <div className="sect" style={{ marginBottom: 6 }}><h3 className="h3">{coachName} replied to your check-in</h3><span className="tiny">{shortDate(freshReply.submittedAt)}</span></div>
          <div className="small" style={{ color: "var(--text)" }}>{freshReply.coachReply}</div>
        </div>
      ) : latest ? (
        <div className="card"><div className="small">Check-in sent {shortDate(latest.submittedAt)}. Next one is due {WEEKDAY_NAMES[progress.checkInDay]}.</div></div>
      ) : null}

      {/* On a training day the readiness check before the first set asks this, so the card is for rest days and after the session. */}
      {on("mood") && !checkedIn && !(status === "ready" && !log && w.items.length > 0) && (
        <div className="card">
          <div className="sect" style={{ marginBottom: 8 }}><h3 className="h3">How are you feeling today?</h3><span className="tiny">10 seconds</span></div>
          <div className="rpe">
            {MOODS.map((m, i) => <button key={m} className={mood === i ? "on" : ""} onClick={() => setMood(i)} style={{ fontFamily: "var(--ui)", fontSize: 13 }}>{m}</button>)}
          </div>
          {mood !== null && <button className="btn sec block" style={{ marginTop: 10 }} onClick={() => { store.sendMessage("client", `Feeling ${MOODS[mood]!.toLowerCase()} today`); onCheckIn(); }}>Send to {coachName}</button>}
        </div>
      )}

      {on("dash") && <section aria-label="Dash" className="stack" style={{ gap: 12 }}><TodayDash rings={rings.today} streakDays={rings.streak.days} clientName={clientName} say={say} frequency={frequency}
        quest={dashQuest({ day, plannedToday: week.days.some((d) => d.today && d.planned), trainedToday: !!log || week.days.some((d) => d.today && d.trained),
          water: home.water.goal ? { ml: home.water.ml, goal: home.water.goal } : null, habits: home.habits.due ? { done: home.habits.done, due: home.habits.due } : null,
          rings: on("rings") ? { closed: rings.today.filter((r) => r.closed).length, total: rings.today.length } : null, coach: coachName })}
        chatter={dashChatter({ hour: new Date().getHours(), water: home.water.goal ? { ml: home.water.ml, goal: home.water.goal } : null, streakDays: rings.streak.days,
          week: { done: week.done, planned: week.planned }, trainedToday: week.days.some((d) => d.today && d.trained), plannedToday: week.days.some((d) => d.today && d.planned),
          habits: home.habits.due ? { done: home.habits.done, due: home.habits.due } : null, coach: coachName })} /></section>}
      {(on("rings") || (openTeam && on("community"))) && <section aria-label="Today's rings">
        {on("rings") && <>
        <DailyRings rings={rings.today} streak={rings.streak.days} best={rings.streak.best} />
        <RingWeek days={rings.week} labels={ringLabels} />
        <p className="tiny dr-nudge">{rings.nudge}</p>
        <LevelRow level={lv.level} onOpen={() => setLevels(true)} />
        <FreshMilestone list={lv.list} today={lv.today} say={say} />
        </>}
        {openTeam && on("community") && <TeamPeek onOpen={openTeam} />}
        {levels && <LevelsSheet onClose={() => setLevels(false)} say={say} />}
      </section>}
      <section aria-label="This week">
        <div className="sect" style={{ marginBottom: 8 }}>
          <h2 className="h3">This week</h2>
          <span className="tiny num">{week.done} of {week.planned} done</span>
        </div>
        <WeekStoryCard onOpen={() => setStory(true)} />
        {story && <WeekStoryViewer onClose={() => setStory(false)} />}
      </section>
      {!(go && firstWeek.visible) && <PushPrompt say={say ?? (() => {})} />}
      <HappinessPrompt say={say} fallback={<ReviewPrompt say={say} />} />
    </>
  );
}

/**
 * After today's session (or on a rest day): what the coach has planned next, so there's a reason to open the app again.
 * Only the coach's own plan; nothing here is made up.
 */
function NextUp({ program, week, coachName, streak }: { program: { dayIndex: number; week: number; name: string; minutes: number }[]; week: number; coachName: string; streak: number }) {
  const todayIndex = (new Date().getDay() + 6) % 7;
  const next = nextSession(program, todayIndex, week);
  if (!next) return null;
  const when = whenLabelFor(next.inDays, next.dayIndex);
  return (
    <Tint as="section" tint="var(--viz-1)" aria-label="Next session" className="nx-card">
      <div className="tn-head">
        <span className="tn-ico"><Icons.calendar /></span>
        <div style={{ minWidth: 0 }}>
          <div className="tn-kick">{when} · set by {coachName}</div>
          <h2 className="h2" style={{ margin: "2px 0 0" }}>{next.name}</h2>
          <div className="small num">{next.minutes} min{streak > 0 ? ` · keeps your streak going to ${streak + next.inDays} days` : ""}</div>
        </div>
      </div>
    </Tint>
  );
}
