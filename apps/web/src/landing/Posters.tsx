/* Campaign posters from the earlier APEX site, kept as they were made (same photos, numbers and type), shown in the
   Ember page without a frame: CSS fades their edges into the black page and gives the photos the warm red grade of
   the pyramid video (see .ps in packages/ui/src/landing.css). Original HELIX photos and words only.
   Ideas taken (not copied) from Kamal's references: giant condensed numbers behind a cut-out athlete,
   split colour blocks, type filled with the photo, an athlete resting on a big shape. */

import type { CSSProperties } from "react";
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

/* Blocky letters T R A I N built from rounded bars, laid over each other with soft shadows (style of Kamal's model). */
const TRAIN_BLOCKS: [number, number, number, number, 1 | 2][] = [
  [-3, 3, 23, 8, 1], [4.5, 3, 8, 44, 2], // T
  [23, 3, 8, 44, 2], [23, 3, 19, 8, 1], [34, 3, 8, 21, 2], [23, 17, 19, 8, 1], [33, 22, 8, 25, 2], // R
  [45, 3, 8, 44, 2], [57, 3, 8, 44, 2], [45, 3, 20, 8, 1], [45, 20, 20, 8, 1], // A
  [68.5, 3, 8, 44, 1], // I
  [80, 3, 8, 44, 2], [92, 3, 8, 44, 2], [80, 3, 20, 8, 1], // N
];

export function TrainPoster() {
  return (
    <figure className="ps ps-tr">
      <svg className="tr-ghost" viewBox="0 0 100 50" aria-hidden="true">
        <defs>
          <linearGradient id="tr-g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b9b8bd" /><stop offset="1" stopColor="#5d5c61" /></linearGradient>
          <linearGradient id="tr-g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a3a2a7" /><stop offset="1" stopColor="#47464b" /></linearGradient>
          <filter id="tr-sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx=".5" dy="1.1" stdDeviation="1" floodColor="#000" floodOpacity=".55" /></filter>
          <linearGradient id="tr-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <mask id="tr-mask"><rect width="100" height="50" fill="url(#tr-fade)" /></mask>
        </defs>
        <g mask="url(#tr-mask)" filter="url(#tr-sh)">
          {TRAIN_BLOCKS.map(([x, y, w, h, g], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="2.6" fill={`url(#tr-g${g})`} />)}
        </g>
      </svg>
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

/** Built by a coach: an athlete leaping off a big rounded triangle. */
export function ShapePoster() {
  return (
    <figure className="ps ps-shape">
      <svg className="ps-tri" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M22 18 Q18 14 22 12 L86 30 Q91 32 88 37 L44 92 Q40 96 37 91 Z" />
      </svg>
      <img className="ps-cut" src="/hero/wall-ball-cut.webp" width={1080} height={1350} loading="lazy" alt="A HELIX athlete throwing a medicine ball" />
      <span className="ps-meta tl" aria-hidden="true">Built at HELIX</span>
      <span className="ps-meta br" aria-hidden="true">By a coach // for coaches</span>
      <Grain />
    </figure>
  );
}

/** Final call: the rings photo with NEXT stacked vertically in outline behind the athlete. */
export function NextPoster() {
  return (
    <figure className="ps ps-next">
      <img className="ps-photo" src="/hero/rings.webp" width={1080} height={1350} loading="lazy" alt="" />
      <span className="ps-vert" aria-hidden="true">Next</span>
      <img className="ps-cut" src="/hero/rings-cut.webp" width={1080} height={1350} loading="lazy" alt="A HELIX athlete holding an L-sit on gymnastic rings" />
      <span className="ps-meta br" aria-hidden="true">Start free // 3 clients</span>
      <Grain />
    </figure>
  );
}
