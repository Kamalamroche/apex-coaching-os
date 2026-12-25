import {
  BAND_ADVICE, BAND_LABEL, READINESS_QUESTIONS, RECOVERY_SOURCES, describeLighter, localDate, readinessFromWatch, exerciseFor, lighterSession, readinessOf, vsUsual,
  type Readiness, type ReadinessAnswers, type ReadinessPoint, type Workout, type WorkoutItem,
} from "@apex/core";
import { CountUp, Gauge, Icons, Label, SwipeStart, Tint, useUnits, type Units } from "@apex/ui";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useAppInfo } from "../../app/AppContext";
import { useActivitiesIfAny } from "../../data/ActivityContext";
import { ContributorRows, FACTOR_COLOUR, QUESTION_ICON, ReadinessTrend, answerColour, bandColour } from "../../app/ReadinessViz";

const line = (it: WorkoutItem, u: Units) => `${it.sets}×${it.reps}${it.kg ? ` · ${u.fw(it.kg)}` : ""}`;

/** Before the first set: four taps, then a score screen (score, advice, what's driving it, the week, today's plan).
    On a low day the client can pick a lighter version of today; the programme stays as the coach wrote it. */
export function ReadinessCheck({ workout, history, onStart, onExit }: { workout: Workout; history: ReadinessPoint[] | undefined; onStart: (readiness: Readiness | null, session: Workout) => void; onExit: () => void }) {
  const { coachName } = useAppInfo();
  const { recovery } = useActivitiesIfAny();
  // This morning's watch numbers fill in what they can; the client checks them and answers the rest.
  const watch = useMemo(() => readinessFromWatch(recovery, localDate(new Date())), [recovery]);
  const [a, setA] = useState<Partial<ReadinessAnswers>>(() => watch?.answers ?? {});
  const [step, setStep] = useState<"ask" | "score">("ask");
  const answered = READINESS_QUESTIONS.filter((q) => a[q.key]).length;
  const cards = useRef<Partial<Record<keyof ReadinessAnswers, HTMLDivElement | null>>>({});
  /** A first answer glides the next open question into view, so the four taps flow down the page. */
  const answer = (key: keyof ReadinessAnswers, n: number) => {
    const first = !a[key];
    const next = { ...a, [key]: n };
    setA(next);
    if (!first) return;
    const open = READINESS_QUESTIONS.find((q) => !next[q.key]);
    const el = open && cards.current[open.key];
    if (el && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 180);
  };
  const r = answered === READINESS_QUESTIONS.length ? readinessOf(a as ReadinessAnswers) : null;

  if (step === "score" && r) return <Score r={r} workout={workout} history={history} onBack={() => setStep("ask")} onStart={onStart} onExit={onExit} />;

  return (
    <div className="shell">
      <div className="top">
        <button className="iconbtn" onClick={onExit} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icons.close width={15} height={15} /> Exit</button>
        <span className="small" style={{ fontWeight: 700 }}>{workout.name}</span>
        <button className="link" onClick={() => onStart(null, workout)}>Skip</button>
      </div>
      <main className="main" style={{ paddingBottom: 40 }}>
        <Tint as="section" tint="var(--act)" className="rdy-hero row">
          <Gauge value={answered ? (answered / 4) * 100 : null} size={84} stroke={6} color="var(--act)" label={`${answered} of 4 answered`}>
            <b className="rdy-num sm">{answered}<span style={{ fontSize: 13, color: "var(--text3)" }}>/4</span></b>
          </Gauge>
          <div style={{ textAlign: "left" }}>
            <div className="eyebrow">Daily readiness</div>
            <h1 className="h1" style={{ fontSize: 22 }}>How are you feeling today?</h1>
            <div className="small" style={{ marginTop: 4 }}>Four taps. {coachName} sees this with your session.</div>
          </div>
        </Tint>

        {watch && (
          <Tint tint="var(--viz-1)">
            <div className="row" style={{ gap: 8 }}><span style={{ flexShrink: 0 }}><Label kind="data">From {RECOVERY_SOURCES[watch.source]}</Label></span><span className="tiny">Filled in for you. Change anything that feels off.</span></div>
            <div className="rc-rows">
              {READINESS_QUESTIONS.filter((q) => watch.why[q.key]).map((q) => {
                const Icon = QUESTION_ICON[q.key];
                return <div key={q.key} className="rc-row"><span className="rdy-ico sm" style={{ "--c": FACTOR_COLOUR[q.key] } as CSSProperties}><Icon /></span><span><b>{q.label}</b>{watch.why[q.key]}</span></div>;
              })}
            </div>
          </Tint>
        )}

        {READINESS_QUESTIONS.map((q) => {
          const v = a[q.key];
          const Icon = QUESTION_ICON[q.key];
          return (
            <div key={q.key} ref={(el) => { cards.current[q.key] = el; }} className={`rdy-q tn ${v ? "done-q" : ""}`} role="group" aria-label={q.label} style={{ "--c": FACTOR_COLOUR[q.key], "--tint": FACTOR_COLOUR[q.key], "--q": answerColour(v) } as CSSProperties}>
              <div className="rdy-qh">
                <span className="rdy-ico"><Icon /></span>
                <div><h3 className="h3">{q.label}</h3><div className="tiny">1 {q.low} · 5 {q.high}</div></div>
                <span className="rdy-val">{v ? q.scale[v - 1] : "Tap a level"}</span>
              </div>
              <div className="rdy-lvl">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className={`${v && n <= v ? "fill" : ""} ${v === n ? "on" : ""}`} aria-pressed={v === n} aria-label={`${q.label} ${n}: ${q.scale[n - 1]}`} onClick={() => answer(q.key, n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        <button className="btn act block rdy-go" style={{ minHeight: 54, fontSize: 16 }} disabled={!r} onClick={() => { setStep("score"); window.scrollTo(0, 0); }}>
          {r ? "See my readiness" : `${4 - answered} to go`}
        </button>
      </main>
    </div>
  );
}

function Score({ r, workout, history, onBack, onStart, onExit }: { r: Readiness; workout: Workout; history: ReadinessPoint[] | undefined; onBack: () => void; onStart: (readiness: Readiness | null, session: Workout) => void; onExit: () => void }) {
  const u = useUnits();
  const colour = bandColour(r.band);
  const advice = BAND_ADVICE[r.band];
  const usual = vsUsual(history, r.score);
  const lighter = r.band !== "ready" ? lighterSession(workout, r.band) : null;
  const changed = lighter ? workout.items.map((it, i) => [it, lighter.items[i]!] as const).filter(([b, l]) => line(b, u) !== line(l, u)) : [];
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="shell">
      <div className="top">
        <button className="iconbtn" onClick={onExit} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icons.close width={15} height={15} /> Exit</button>
        <span className="small" style={{ fontWeight: 700 }}>Your readiness</span>
        <button className="link" onClick={onBack}>Edit answers</button>
      </div>
      <main className="main" style={{ paddingBottom: 40 }}>
        <Tint as="section" tint={colour} className="rdy-hero" style={{ "--band": colour } as CSSProperties}>
          <div className="eyebrow">{today}</div>
          <Gauge value={r.score} size={210} stroke={10} color={colour} label={`Readiness ${r.score} out of 100, ${BAND_LABEL[r.band]}`}>
            <b className="rdy-num num"><CountUp value={r.score} /></b><span className="rdy-word">{BAND_LABEL[r.band]}</span>
          </Gauge>
          {usual && (
            <span className="rdy-delta" style={{ "--d": usual.diff >= 0 ? "var(--good)" : "var(--crit)" } as CSSProperties}>
              <b className="num">{usual.diff >= 0 ? "+" : "−"}{Math.abs(usual.diff)}</b> {usual.diff >= 0 ? "above" : "below"} your usual <span className="num">{usual.usual}</span>
            </span>
          )}
          <div style={{ textAlign: "center" }}>
            <h2 className="h2" style={{ fontSize: 22 }}>{advice.title}</h2>
            <div className="small" style={{ marginTop: 4 }}>{advice.line}</div>
          </div>
        </Tint>

        <section>
          <div className="sect"><h3 className="h3">What's driving it</h3><Label kind="data">Data · your answers</Label></div>
          <Tint tint="var(--viz-1)"><ContributorRows answers={r} /></Tint>
        </section>

        <section>
          <div className="sect"><h3 className="h3">Your last sessions</h3><span className="tiny">Readiness score</span></div>
          <Tint tint="var(--gold)"><ReadinessTrend points={history ?? []} today={r.score} usual={usual?.usual ?? null} /></Tint>
        </section>

        <section>
          <div className="sect"><h3 className="h3">Today's plan</h3><span className="tiny">{workout.name}</span></div>
          {lighter ? (
            <Tint tint="var(--act)">
              <div className="row" style={{ gap: 8 }}><Label kind="ai">AI suggestion</Label><span className="tiny">Rule-based · your choice</span></div>
              <div className="small" style={{ color: "var(--text)" }}>A lighter version of today: {describeLighter(r.band === "ready" ? "steady" : r.band)}. Same exercises, so it still counts.</div>
              {changed.length > 0 && (
                <div className="list">
                  {changed.slice(0, 4).map(([b, l]) => (
                    <div key={b.key} className="tiny num cop-row" style={{ padding: "5px 0", borderTop: "1px solid var(--line)" }}>
                      <span style={{ color: "var(--text)" }}>{exerciseFor(b).name}</span> <s>{line(b, u)}</s> → {line(l, u)}
                    </div>
                  ))}
                  {changed.length > 4 && <div className="tiny" style={{ paddingTop: 4 }}>and {changed.length - 4} more</div>}
                </div>
              )}
              <div className="row">
                <button className="btn ghost" style={{ flex: 1 }} onClick={() => onStart(r, workout)}>Train as planned</button>
                <button className="btn act" style={{ flex: 1 }} onClick={() => onStart({ ...r, adjusted: true }, lighter)}>Go lighter</button>
              </div>
            </Tint>
          ) : (
            <Tint tint="var(--act)">
              <div className="small" style={{ color: "var(--text)" }}>As {workout.items.length ? "planned" : "written"}: <span className="num">{workout.items.length}</span> exercises · about <span className="num">{workout.minutes}</span> min.</div>
              <SwipeStart solid label="Swipe to start workout" onStart={() => onStart(r, workout)} />
            </Tint>
          )}
        </section>
      </main>
    </div>
  );
}
