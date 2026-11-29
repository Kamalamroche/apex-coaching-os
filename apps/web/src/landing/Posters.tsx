/* Campaign posters from the earlier APEX site, kept as they were made (same photos, numbers and type), shown in the
   Ember page without a frame: CSS fades their edges into the black page and gives the photos the warm red grade of
   the pyramid video (see .ps in packages/ui/src/landing.css). Original HELIX photos and words only.
   Ideas taken (not copied) from Kamal's references: giant condensed numbers behind a cut-out athlete,
   split colour blocks, type filled with the photo, an athlete resting on a big shape. */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Icons } from "@apex/ui";

const Grain = () => <i className="ps-grain" aria-hidden="true" />;

/** Morning Brief: one still picture, seen from above (Higgsfield). A red panel inside a light grey border with long
    shadows, four trainers in black on white chairs with laptops and tablets, three clients training in white, lilac and
    sand. APEX and the red date tag sit up on the grey; the headline sits on the red's top edge and behind the people
    (a cut-out of the people is layered over it), ghost serif words below, and each trainer has a notification in a
    different style, sized to the picture. Layout idea from Kamal's poster reference; scene, people and words are original. */
const NOTES: { cls: string; side: "left" | "right"; x: string; y: string; k?: string; t: string; av?: string }[] = [
  { cls: "n-card", side: "right", x: "6cqw", y: "10.4cqw", k: "Who needs you", t: "Amara missed 2 sessions" },
  { cls: "n-dark", side: "left", x: "25.5cqw", y: "36cqw", k: "Check-in", t: "Priya sent her week" },
  { cls: "n-chat", side: "left", x: "21.5cqw", y: "75cqw", av: "KT", t: "Kenji: can we move Thursday?" },
  { cls: "n-pill", side: "right", x: "4.5cqw", y: "60.5cqw", t: "Session paid · £45" },
];

export function BriefPoster() {
  return (
    <figure className="ps ps-top">
      <img className="ps-bg" src="/site/brief-top.webp" alt="Seen from above on a red floor: four trainers on white chairs with laptops and tablets, three clients training around them" loading="lazy" />
      <span className="ps-ghost" aria-hidden="true"><span>Who</span><span>needs</span><span>you</span></span>
      <span className="ps-head" aria-hidden="true"><span>Morning</span><span>brief</span></span>
      <img className="ps-people" src="/site/brief-top-people.webp" alt="" aria-hidden="true" loading="lazy" />
      <span className="ps-meta tl" aria-hidden="true">APEX</span>
      <span className="ps-meta tr" aria-hidden="true"><b className="ps-tag">Monday</b>07:30</span>
      {NOTES.map((n) => (
        <span key={n.t} className={`ps-note ${n.cls}`} style={{ [n.side]: n.x, top: n.y } as CSSProperties} aria-hidden="true">
          {n.av ? <i className="av">{n.av}</i> : <i className="dot" />}
          <span>{n.k && <small>{n.k}</small>}<b>{n.t}</b></span>
        </span>
      ))}
      <Grain />
    </figure>
  );
}

/** Train (section 2, "Today's session, one tap away"): one still picture in the layout of Kamal's app-showcase
    reference. Dark background with giant letters behind, the real client app (Today screen) on a phone in the
    centre, a row of colour-graded Higgsfield athlete cards running through it, outline tags and dash labels.
    Scene, photos and words are original. */
const TRAIN_CARDS: { src: string; who: string; what: string; time: string }[] = [
  { src: "/site/train-card-1.webp", who: "Amara", what: "Lower A", time: "48 min" },
  { src: "/site/train-card-2.webp", who: "Dev", what: "Overhead press", time: "5 × 5" },
  { src: "/site/train-card-3.webp", who: "Mei", what: "Rest 90 s", time: "1:30" },
  { src: "/site/train-card-4.webp", who: "Tom", what: "Row 4 × 8", time: "32 kg" },
  { src: "/site/train-card-5.webp", who: "Sofia", what: "Core finisher", time: "12 min" },
];

const TRAIN_DUO = [
  { src: "/site/train-card-6.webp", time: "20 swings" },
  { src: "/site/train-card-7.webp", time: "30 s on" },
];

export function TrainPoster() {
  return (
    <figure className="ps ps-tr">
      <span className="tr-ghost" aria-hidden="true">Train</span>
      <span className="tr-tags" aria-hidden="true"><i>Client app</i><i>Workout</i><i>Timer</i><br /><i>Cues</i><i>Habits</i><i>Check-ins</i></span>
      <span className="tr-tags tr-tags-r" aria-hidden="true"><i>Today</i><i>One tap</i></span>
      <span className="tr-dash" style={{ left: "6cqw", top: "36cqw" }} aria-hidden="true">Today’s session</span>
      <span className="tr-dash" style={{ right: "6cqw", top: "36cqw" }} aria-hidden="true">Cues on every set</span>
      <span className="tr-dash" style={{ left: "6cqw", top: "90cqw" }} aria-hidden="true">Rest timer</span>
      <span className="tr-dash" style={{ left: "6cqw", top: "98cqw" }} aria-hidden="true">Last time’s kg</span>
      <span className="tr-phone">
        <span className="tr-screen">
          <img className="tr-shot" src="/site/client-today-light.webp" width={780} height={1688} loading="lazy" alt="The APEX client app: today's session, Lower A, week 4 of 8" />
          <span className="tr-duo" aria-hidden="true">
            {TRAIN_DUO.map((d) => (
              <span key={d.src} className="tr-mini">
                <img src={d.src} alt="" loading="lazy" />
                <b className="tr-chip">▷ {d.time}</b>
                <i className="tr-star" />
              </span>
            ))}
          </span>
          <span className="tr-nav" aria-hidden="true">
            <b><Icons.today />Today</b><Icons.train /><Icons.progress /><Icons.chat /><Icons.more />
          </span>
        </span>
      </span>
      {TRAIN_CARDS.map((c, i) => (
        <span key={c.who} className={`tr-card c${i}`} aria-hidden="true">
          <img src={c.src} alt="" loading="lazy" />
          <b className="tr-chip">▷ {c.time}</b>
          <i className="tr-star" />
          <span className="tr-who"><i>{c.who[0]}</i><span><b>{c.who}</b><small>{c.what}</small></span></span>
        </span>
      ))}
      <span className="tr-say" aria-hidden="true">Today’s session<br />one tap away</span>
      <span className="tr-cap" aria-hidden="true">Clients open straight onto the workout you wrote.<br />No download needed.</span>
      <Grain />
    </figure>
  );
}

/** Progress (section 3, "Progress they can see"): one still picture in the layout of Kamal's studio reference. The same
    HELIX athlete pressing overhead, recoloured into a blue studio (Higgsfield), with a tilted smoked-glass panel in front
    that lists her progress the way a playlist lists songs (personal bests, measurements, check-in photos) and a player
    for the block she is in at the bottom. Scene, photo and words are original. */
const GROW_ROWS: { th: string; t: string; s: string; pb?: boolean }[] = [
  { th: "hinge", t: "Deadlift", s: "120 kg · new personal best", pb: true },
  { th: "squat", t: "Back squat", s: "95 kg × 5 · +7.5 kg" },
  { th: "upper", t: "Overhead press", s: "42.5 kg · +5 kg in 6 weeks", pb: true },
  { th: "bench", t: "Bench press", s: "62.5 kg × 3 · RPE 8" },
  { th: "core", t: "Waist", s: "−4 cm since week 1" },
  { th: "lower", t: "Body weight", s: "63.2 kg · steady 4 weeks" },
  { th: "mobility", t: "Check-in photos", s: "Week 1 next to week 6" },
  { th: "dumbbell", t: "Lower A", s: "Logged today · 14 sets", pb: true },
];

export function GrowPoster() {
  return (
    <figure className="ps ps-gr">
      <img className="ps-bg" src="/site/grow-blue.webp" width={1080} height={1350} loading="lazy" alt="A HELIX athlete pressing two dumbbells overhead in a blue studio" />
      <span className="gw-panel" aria-hidden="true">
        <span className="gw-status"><Icons.back /><span>07:30<i className="gw-batt" /></span></span>
        <span className="gw-head">
          <small>Progress</small>
          <b>Priya <Icons.trophy /></b>
          <span>Every logged set, in one timeline.</span>
        </span>
        <span className="gw-list">
          {GROW_ROWS.map((r) => (
            <span key={r.t} className="gw-row">
              <img src={`/site/grow-th-${r.th}.webp`} alt="" loading="lazy" />
              <span className="gw-txt"><b>{r.t}</b><small><i><Icons.play /></i>{r.s}</small></span>
              {r.pb ? <em>PB</em> : <span />}
              <span className="gw-dots">···</span>
            </span>
          ))}
        </span>
        <span className="gw-player">
          <span className="gw-now">
            <img src="/site/grow-th-upper.webp" alt="" loading="lazy" />
            <span><b>Overhead press</b><small>Strength block · set 3 of 4</small></span>
            <span className="gw-rest"><Icons.clock />1:30</span>
          </span>
          <span className="gw-sets">
            <i className="done">40 × 8</i><i className="done">42.5 × 6</i><i className="on">42.5 × 6</i><i>42.5 × 5</i>
          </span>
          <span className="gw-ctrl">
            <span className="gw-step"><i>−</i><b>42.5<small>kg</small></b><i>+</i></span>
            <span className="gw-step"><b>6<small>reps</small></b></span>
            <b className="gw-log"><Icons.check />Log set</b>
          </span>
        </span>
      </span>
      <Grain />
    </figure>
  );
}

/** Form check (how it works, "Coach from one place"): one still picture in the split layout of Kamal's technique
    reference. The same HELIX athlete twice, wrong on the left (red circle on the fault, cross) and right on the right
    (tick, drill), a play button between, the coach's reply and a video bar along the bottom. Photos and words are
    original; the earlier medicine-ball picture stays in git history. */
export function ShapePoster() {
  return (
    <figure className="ps ps-fc">
      <span className="fk-half l"><img src="/site/form-wrong.webp" width={540} height={1350} loading="lazy" alt="A HELIX athlete squatting with his knees caving in and heels lifting" /></span>
      <span className="fk-half r"><img src="/site/form-right.webp" width={540} height={1350} loading="lazy" alt="The same athlete squatting well with a dowel overhead, knees out and heels down" /></span>
      <i className="fk-badge no" aria-hidden="true"><Icons.close /></i>
      <i className="fk-badge ok" aria-hidden="true"><Icons.check /></i>
      <span className="fk-ring" aria-hidden="true" />
      <span className="fk-play" aria-hidden="true"><Icons.play /></span>
      <span className="fk-reply" aria-hidden="true"><i>K</i><span><small>Coach · form check</small><b>Knees out, heels down. Try it with the dowel.</b></span></span>
      <span className="fk-title" aria-hidden="true">Squat</span>
      <span className="fk-bar" aria-hidden="true">
        <Icons.play /><small>0:03 / 0:08</small><span><i /></span>
      </span>
      <Grain />
    </figure>
  );
}

/** On the plan (FAQ, "Good to know"): one still picture in the style of Kamal's calendar-track reference. A HELIX
    runner seen from above on a dark track painted as a calendar (Higgsfield), today's square in red under his feet,
    his long shadow across the week and the trainer's promise written on today. Photo and words are original. */
export function NextPoster() {
  return (
    <figure className="ps ps-plan">
      <img className="ps-bg" src="/site/plan-run.webp" width={1080} height={1350} loading="lazy" alt="Seen from above: a HELIX runner on a dark track painted as a calendar, today's square in red" />
      <span className="pl-say" aria-hidden="true">You plan the week.<br />They show up today.</span>
      <span className="ps-meta br pl-meta" aria-hidden="true">APEX · Today 29</span>
      <Grain />
    </figure>
  );
}

/** Chapter 03 picture: the latest posters on a black stage, turning like Kamal's card-carousel reference. One card
    in front, its neighbours peeking out behind on each side, a new card slides to the front about every 1.4 s.
    Pauses off screen; reduced motion shows the first card still. */
const DECK = [BriefPoster, TrainPoster, ShapePoster, NextPoster];
export function PosterDeck() {
  const [at, setAt] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    let t: number | undefined;
    const start = () => { if (t === undefined) t = window.setInterval(() => setAt((a) => (a + 1) % DECK.length), 1400); };
    const stop = () => { if (t !== undefined) { clearInterval(t); t = undefined; } };
    if (typeof IntersectionObserver !== "function") { start(); return stop; }
    const io = new IntersectionObserver(([e]) => (e?.isIntersecting ? start() : stop()));
    io.observe(el);
    return () => { io.disconnect(); stop(); };
  }, []);
  const n = DECK.length;
  return (
    <div ref={ref} className="pdk" role="img" aria-label="The APEX pictures turning one by one: morning brief, today's session, form check and the weekly plan">
      {DECK.map((Card, i) => {
        const d = (i - at + n) % n;
        const pos = d === 0 ? "mid" : d === 1 ? "next" : d === n - 1 ? "prev" : "back";
        return <div key={i} className={`pdk-card ${pos}`} aria-hidden="true"><Card /></div>;
      })}
    </div>
  );
}
