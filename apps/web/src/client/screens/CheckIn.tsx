import { RATINGS, foodWeek, localDate, targetsFor, workoutOn, answersFor, parseNumber, type AnswerValues, type CheckInInput, type PhotoUpload, type RatingKey } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { BackLink, Icons, RatingPicker, Tint, WheelInput, useUnits } from "@apex/ui";
import { useLifestyle } from "../../data/LifestyleContext";
import { PagePeek } from "../../app/DashParts";
import { FoodWeekCard } from "../../app/NutritionStyleParts";
import { useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { MeasureInputs, PoseSlots, blankMeasures, parseMeasures } from "../../app/ProgressParts";
import { useStore } from "../../data/StoreContext";
import { PageBanner } from "../../app/PageBanner";

type Ratings = Record<RatingKey, number | null>;
const noRatings = (): Ratings => Object.fromEntries(RATINGS.map((r) => [r.key, null])) as Ratings;

/** The weekly check-in: body, photos, how the week went, and a few words for the coach. */
export function CheckIn({ onExit, onDone }: { onExit: () => void; onDone: () => void }) {
  const store = useStore();
  const { coachName } = useAppInfo();
  const { progress } = useApexState(store);
  const u = useUnits();
  const lastKg = progress.checkIns.find((c) => c.weightKg !== null)?.weightKg;
  const lastWeight = lastKg == null ? lastKg : u.w(Number(lastKg));
  const [weight, setWeight] = useState("");
  const [sleep, setSleep] = useState("");
  // The week's food from the log, so nutrition isn't rated from memory. The client can still change the rating.
  const life = useLifestyle();
  const { program, workout } = useApexState(store);
  const week = life.status === "ready" && life.targets && life.style !== "photos" ? foodWeek(life.food, (d) => targetsFor(life.targets!, !!workoutOn(program, workout.week, d)), localDate(new Date())) : null;
  const [ratings, setRatings] = useState<Ratings>(() => ({ ...noRatings(), nutrition: week?.rating ?? null }));
  const [measures, setMeasures] = useState(blankMeasures);
  const [showMeasures, setShowMeasures] = useState(false);
  const [photos, setPhotos] = useState<PhotoUpload[]>([]);
  const [words, setWords] = useState({ wins: "", struggles: "", note: "" });
  const questions = progress.questions ?? [];
  const [own, setOwn] = useState<AnswerValues>({});
  const answers = answersFor(questions, own);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Typed in the person's unit, saved in kg.
  const typed = parseNumber(weight);
  const weightKg = typed === null ? null : u.toKg(typed);
  const sleepHours = parseNumber(sleep);
  const answered = weightKg !== null || sleepHours !== null || Object.values(ratings).some((v) => v !== null) || Object.values(words).some((w) => w.trim()) || photos.length > 0 || answers.length > 0;

  const send = async () => {
    setSending(true);
    setErr(null);
    const checkIn: CheckInInput = { weightKg, sleepHours, ...ratings, ...words, answers };
    try {
      await store.submitCheckIn(checkIn, { ...parseMeasures(measures, u), weightKg }, photos);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send your check-in. Check your connection and try again.");
      setSent(!!(e as { sent?: boolean } | null)?.sent);
      setSending(false);
    }
  };

  return (
    <>
      <BackLink onClick={onExit}>Back</BackLink>
      <PageBanner pic="checkin" title="Check-in" caption="How was your week?" />
      <div><p className="sub" style={{ margin: 0 }}>About two minutes. {coachName} reads every one and uses it to plan next week. Skip anything you don't track.</p></div>
      <PagePeek page="checkin" />

      <Tint as="section" tint="var(--viz-1)" className="stack">
        <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.figure /></span><h2 className="h2">Body</h2></div>
        <label className="small" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          Weight this morning, {u.weight}
          <WheelInput id="ci-weight" title="Weight this morning" unit={u.weight} min={Math.round(u.w(30))} max={Math.round(u.w(250))} step={0.1} fallback={lastWeight ? Number(lastWeight) : 70} placeholder={lastWeight ? `Last time ${lastWeight}` : u.weight === "lb" ? "e.g. 160.4" : "e.g. 72.4"} value={weight} onChange={setWeight} />
        </label>
        {showMeasures ? (
          <MeasureInputs value={measures} onChange={setMeasures} last={progress.measurements} skip={["weightKg"]} />
        ) : (
          <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={() => setShowMeasures(true)}>+ Add tape measurements and body fat</button>
        )}
      </Tint>

      <Tint as="section" tint="var(--viz-4)" className="stack">
        <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.camera /></span><h2 className="h2">Progress photos</h2><span className="tiny">Optional</span></div>
        <PoseSlots value={photos} onChange={setPhotos} />
      </Tint>

      <Tint as="section" tint="var(--viz-3)" className="stack">
        <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.sleep /></span><h2 className="h2">Your week</h2></div>
        <label className="small" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          Average sleep, hours a night
          <input id="ci-sleep" className="field num" inputMode="decimal" placeholder="e.g. 7.5" value={sleep} onChange={(e) => setSleep(e.target.value)} />
        </label>
        {week && <FoodWeekCard week={week} coachName={coachName} />}
        {RATINGS.map((r) => (
          <RatingPicker key={r.key} label={r.label} low={r.low} high={r.high} value={ratings[r.key]} onChange={(v) => setRatings((s) => ({ ...s, [r.key]: v }))} />
        ))}
      </Tint>

      {questions.length > 0 && (
        <Tint as="section" tint="var(--viz-2)" className="stack" aria-label={`Questions from ${coachName}`}>
          <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.chat /></span><h2 className="h2">From {coachName}</h2><span className="tiny">{questions.length} question{questions.length === 1 ? "" : "s"}</span></div>
          {questions.map((q) => q.kind === "scale" ? (
            <RatingPicker key={q.id} label={q.text} low="Not at all" high="Very" value={typeof own[q.id] === "number" ? (own[q.id] as number) : null} onChange={(v) => setOwn((s) => ({ ...s, [q.id]: v }))} />
          ) : q.kind === "yesno" ? (
            <div key={q.id} role="group" aria-label={q.text}>
              <div className="h3" style={{ marginBottom: 6 }}>{q.text}</div>
              <div className="chips">
                {([[true, "Yes"], [false, "No"]] as const).map(([v, label]) => (
                  <button key={label} type="button" className={`chip ${own[q.id] === v ? "on" : ""}`} aria-pressed={own[q.id] === v} onClick={() => setOwn((s) => ({ ...s, [q.id]: s[q.id] === v ? null : v }))}>{label}</button>
                ))}
              </div>
            </div>
          ) : (
            <label key={q.id} className="small" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="h3">{q.text}</span>
              <textarea className="field" rows={2} maxLength={2000} value={typeof own[q.id] === "string" ? (own[q.id] as string) : ""} onChange={(e) => setOwn((s) => ({ ...s, [q.id]: e.target.value }))} />
            </label>
          ))}
        </Tint>
      )}

      <Tint as="section" tint="var(--good)" className="stack">
        <div className="tn-head"><span className="tn-ico" aria-hidden><Icons.edit /></span><h2 className="h2">In your words</h2></div>
        {([["wins", "Wins this week", "A PR, a good habit, anything you're proud of"], ["struggles", "What was hard?", "Pain, missed sessions, cravings, busy days"], ["note", `Anything else for ${coachName}?`, "Questions, holidays coming up, requests"]] as const).map(([k, label, hint]) => (
          <label key={k} className="small" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {label}
            <textarea id={`ci-${k}`} className="field" rows={2} maxLength={2000} placeholder={hint} value={words[k]} onChange={(e) => setWords((w) => ({ ...w, [k]: e.target.value }))} />
          </label>
        ))}
      </Tint>

      {err && <div className="card" style={{ borderColor: "var(--crit)", background: "var(--crit-soft)" }}><div className="small" style={{ color: "var(--text)" }}>{err}</div></div>}
      {sent ? (
        <button className="btn act block" style={{ minHeight: 52 }} onClick={onDone}>Done</button>
      ) : (
        <button className="btn act block" style={{ minHeight: 52 }} disabled={!answered || sending} onClick={() => void send()}>
          {sending ? (photos.length ? "Uploading photos…" : "Sending…") : `Send to ${coachName}`}
        </button>
      )}
    </>
  );
}
