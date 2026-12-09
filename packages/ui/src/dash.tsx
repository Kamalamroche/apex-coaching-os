import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { DashBody, DashLook, DashLookId } from "@apex/core";
import { createPortal } from "react-dom";
import { drawApexMark } from "./brandMark";
import { Icons } from "./icons";
import "./dash.css";

/* Dash, the APEX ostrich (9 Dec 2026). Original Higgsfield character in the website's grey studio.
   Clips are 5-second loops that start and end on the same frame, so moods change without a jump.
   Files: /dash/<clip>.mp4 with a /dash/<clip>.webp poster, /dash/look-<id>.webp for the collection. */

const clipSrc = (clip: string) => `/dash/${clip}.mp4`;
const posterSrc = (clip: string) => `/dash/${clip}.webp`;
export const dashLookSrc = (id: DashLookId) => `/dash/look-${id}.webp`;

const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One looping clip of Dash, or her still when motion is reduced. Cross-fades when the clip changes. */
export function DashClip({ clip, label }: { clip: string; label: string }) {
  const [shown, setShown] = useState(clip);
  const [fading, setFading] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (clip === shown) return;
    setFading(true);
    const t = window.setTimeout(() => { setShown(clip); setFading(false); }, 220);
    return () => window.clearTimeout(t);
  }, [clip, shown]);
  useEffect(() => { ref.current?.play?.().catch(() => { /* autoplay blocked: the poster stays */ }); }, [shown]);
  const still = reduceMotion();
  return (
    <div className={`dash-clip${fading ? " fading" : ""}`} role="img" aria-label={label}>
      {still ? <img src={posterSrc(shown)} alt="" /> : (
        <video ref={ref} key={shown} src={clipSrc(shown)} poster={posterSrc(shown)} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
      )}
    </div>
  );
}

/** Today's Dash: the progress shown as a character. Tapping opens her page. */
export function DashStage({ clip, mood, line, bodyLine, onOpen }: { clip: string; mood: string; line: string; bodyLine: string; onOpen: () => void }) {
  return (
    <button className="dash-stage" onClick={onOpen} aria-label={`Dash: ${line} Open Dash`}>
      <DashClip clip={clip} label={`Dash the ostrich, ${mood}`} />
      <span className="dash-kick">Dash</span>
      <span className="dash-copy">
        <b>{line}</b>
        <small>{bodyLine}</small>
      </span>
      <span className="dash-go" aria-hidden="true"><Icons.forward width={16} height={16} /></span>
    </button>
  );
}

/** How far up her the goal fills: to the neck, so her face always shows. */
const NECK = 0.71;

/** One drink's share of the fill: its colour and how much was drunk. */
export interface DashLayer { colour: string; ml: number }

/**
 * Water: Dash is the glass. Each drink pours into her in its own colour, stacked in the order drunk,
 * until she is full at the day's goal. Where nothing has reached yet she stays a pale outline.
 */
export function DashVessel({ layers, goal, body = "fit", size = "big", label }: { layers: DashLayer[]; goal: number; body?: DashBody; size?: "big" | "mini"; label: string }) {
  const cap = (goal > 0 ? goal : 1) / NECK;
  const src = `/dash/cut-${body}.webp`;
  let at = 0;
  const bands = layers.filter((l) => l.ml > 0).map((l) => {
    const bottom = Math.min(1, at / cap);
    at += l.ml;
    return { colour: l.colour, bottom, h: Math.min(1, at / cap) - bottom };
  }).filter((b) => b.h > 0);
  const pct = Math.min(NECK, at / cap);
  const top = bands[bands.length - 1];
  const mask = { WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` } as CSSProperties;
  return (
    <div className={`dv dv-${size}${pct >= NECK ? " full" : ""}`} role="img" aria-label={label}>
      <img className="dv-ghost" src={src} alt="" />
      <div className="dv-liquid" style={mask}>
        {bands.map((b, i) => <i key={i} style={{ bottom: `${b.bottom * 100}%`, height: `${b.h * 100}%`, background: b.colour }} />)}
        {top && pct < NECK && <i className="dv-wave" style={{ bottom: `${pct * 100}%`, color: top.colour }} />}
      </div>
      <img className="dv-shade" src={src} alt="" style={{ clipPath: `inset(${(1 - pct) * 100}% 0 0 0)` }} />
      <img className="dv-head" src={src} alt="" />
    </div>
  );
}

/** A habit's icon as a tiny looping Dash, with an optional progress line along the bottom. */
export function DashHabitTile({ clip, label, pct, night = false }: { clip: string; label: string; pct?: number; night?: boolean }) {
  const p = pct == null ? null : Math.max(0, Math.min(1, pct));
  return (
    <div className={`dash-tile${night ? " night" : ""}`} role="img" aria-label={label}>
      <DashClip clip={clip} label="" />
      {p != null && <i className="dash-tile-bar" style={{ transform: `scaleX(${p})` }} />}
    </div>
  );
}

type GlassShape = "tumbler" | "highball" | "mug" | "teacup" | "bottle";
const SHAPE: Record<string, GlassShape> = { water: "tumbler", sparkling: "tumbler", milk: "tumbler", juice: "highball", soda: "highball", coffee: "mug", tea: "teacup", sports: "bottle" };
const OUTLINE: Record<GlassShape, string> = {
  tumbler: "M11 8h26l-3.2 41.5a3 3 0 0 1-3 2.5H17.2a3 3 0 0 1-3-2.5z",
  highball: "M14 6h20l-1.6 44a2 2 0 0 1-2 2H17.6a2 2 0 0 1-2-2z",
  mug: "M9 14h24v32a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z",
  teacup: "M6 20h30c0 13-6.5 23-15 23S6 33 6 20z",
  bottle: "M19 3h10v6l5 7v31a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16l5-7z",
};
const LEVEL: Record<GlassShape, number> = { tumbler: 20, highball: 18, mug: 21, teacup: 25, bottle: 23 };

/** A small, quiet line drawing of a glass or cup, with the drink in its colour. Fine strokes, no cartoon extras. */
export function DrinkGlass({ drink, colour }: { drink: string; colour: string }) {
  const shape = SHAPE[drink] ?? "tumbler";
  const id = useId();
  const fizz = drink === "sparkling" || drink === "soda";
  return (
    <svg className="dv-glass" viewBox="0 0 48 56" aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}><path d={OUTLINE[shape]} /></clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={colour} stopOpacity=".78" />
          <stop offset=".45" stopColor={colour} />
          <stop offset="1" stopColor={colour} stopOpacity=".86" />
        </linearGradient>
      </defs>
      {shape === "teacup" && <path d="M5 47.5h32" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />}
      <path d={OUTLINE[shape]} fill="currentColor" fillOpacity=".05" />
      <g clipPath={`url(#${id}c)`}>
        <rect x="0" y={LEVEL[shape]} width="48" height="56" fill={`url(#${id}g)`} />
        <rect x="0" y={LEVEL[shape]} width="48" height="1" fill="#fff" fillOpacity=".5" />
        {fizz && <g fill="#fff" fillOpacity=".55"><circle cx="21" cy="40" r=".9" /><circle cx="27" cy="33" r=".7" /><circle cx="24" cy="28" r=".6" /><circle cx="28" cy="44" r=".8" /></g>}
      </g>
      {shape === "highball" && <path d="M28 22 35 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />}
      {shape === "mug" && <path d="M33 21h3a5.5 5.5 0 0 1 0 11h-3" fill="none" stroke="currentColor" strokeWidth="1.2" />}
      {shape === "teacup" && <path d="M35.5 24.5a4.5 4.5 0 0 1 0 9h-2" fill="none" stroke="currentColor" strokeWidth="1.2" />}
      {shape === "bottle" && <path d="M19 6.5h10" stroke="currentColor" strokeWidth="1.2" />}
      <path d={OUTLINE[shape]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/** Pick what's being drunk: a glass or cup per drink, filled in its colour. */
export function DrinkPicker({ drinks, value, onChange }: { drinks: { id: string; label: string; colour: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="dv-drinks" role="radiogroup" aria-label="What are you drinking?">
      {drinks.map((d) => (
        <button key={d.id} role="radio" aria-checked={d.id === value} className={`dv-drink${d.id === value ? " on" : ""}`} onClick={() => onChange(d.id)}>
          <DrinkGlass drink={d.id} colour={d.colour} />
          <span>{d.label}</span>
        </button>
      ))}
    </div>
  );
}

const BODY_NAMES: Record<DashBody, string> = { soft: "Soft", fit: "Fit", ripped: "Ripped" };

/** Dash's page: her body (streak), the looks to collect (Laurel ranks) and the share card. */
export function DashPage({ clip, line, body, bodyLine, looks, worn, onWear, onShare, onBack }: {
  clip: string; line: string; body: DashBody; bodyLine: string; looks: DashLook[]; worn: DashLookId;
  onWear: (id: DashLookId) => void; onShare: () => void; onBack: () => void;
}) {
  const bodies: DashBody[] = ["soft", "fit", "ripped"];
  const at = bodies.indexOf(body);
  return (
    <div className="dash-page" role="dialog" aria-modal="true" aria-label="Dash">
      <div className="dash-page-top">
        <button className="iconbtn" onClick={onBack} aria-label="Back"><Icons.back width={18} height={18} /></button>
        <span className="eyebrow">Your training buddy</span>
        <span style={{ width: 36 }} />
      </div>
      <div className="dash-hero"><DashClip clip={clip} label="Dash the ostrich" /><img className="dash-hero-look" src={dashLookSrc(worn)} alt="" /></div>
      <h1 className="h1">Dash</h1>
      <p className="sub">{line}</p>
      <button className="btn act block" onClick={onShare}><Icons.share width={16} height={16} /> Share "Dash and I"</button>

      <section className="dash-sec" aria-label="Dash's body">
        <div className="sect"><h2 className="h3">Her body follows your streak</h2></div>
        <p className="small">{bodyLine}</p>
        <div className="dash-bodies">
          {bodies.map((b, i) => (
            <div key={b} className={`dash-body${i <= at ? " on" : ""}${b === body ? " now" : ""}`}>
              <img src={posterSrc(`idle-${b}`)} alt="" />
              <small>{BODY_NAMES[b]}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="dash-sec" aria-label="Dash collection">
        <div className="sect"><h2 className="h3">Collect her looks</h2><span className="tiny num">{looks.filter((l) => l.unlocked).length} of {looks.length}</span></div>
        <p className="small">Every Laurel rank you reach with your coach's workouts unlocks a new Dash. Tap one to wear it on your share cards.</p>
        <div className="dash-looks">
          {looks.map((l) => (
            <button key={l.id} className={`dash-look${l.unlocked ? "" : " locked"}${l.id === worn ? " worn" : ""}`} disabled={!l.unlocked} onClick={() => onWear(l.id)} aria-pressed={l.id === worn} aria-label={`${l.name}: ${l.status}`}>
              <img src={dashLookSrc(l.id)} alt="" />
              <b>{l.name}</b>
              <small>{l.id === worn ? "Wearing" : l.status}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

/** The "Dash and I" card, 1080x1350: Dash in the grey studio, the line, the coach and the APEX mark. */
export async function drawDashCard(opts: { picture: string; line: string; name: string; coach: string; site: string }): Promise<HTMLCanvasElement> {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#D9D8D5";
  g.fillRect(0, 0, W, H);
  try {
    const img = await loadImage(opts.picture);
    const s = Math.max(W / img.width, 1050 / img.height);
    g.drawImage(img, (W - img.width * s) / 2, 0, img.width * s, img.height * s);
  } catch { /* the card still works without the picture */ }
  g.fillStyle = "#F4F3F0";
  g.fillRect(0, 1050, W, 300);
  g.fillStyle = "#EE3F1E";
  g.font = "700 26px 'JetBrains Mono', monospace";
  g.fillText(`${opts.name.toUpperCase()} · TRAINED BY ${opts.coach.toUpperCase()}`, 64, 1112);
  g.fillStyle = "#1F1D1B";
  g.font = "800 58px Archivo, system-ui, sans-serif";
  const words = opts.line.toUpperCase().split(" ");
  let row = "", y = 1186;
  for (const w of words) {
    const test = row ? `${row} ${w}` : w;
    if (g.measureText(test).width > W - 128 && row) { g.fillText(row, 64, y); row = w; y += 64; }
    else row = test;
  }
  g.fillText(row, 64, y);
  drawApexMark(g, W - 64 - 56, 1090, 56);
  g.fillStyle = "#5E5A55";
  g.font = "500 24px Inter, system-ui, sans-serif";
  g.fillText(`Made with APEX · ${opts.site}`, 64, H - 40);
  return c;
}

/* ---------- Dash pops up live for wins anywhere in the client app ---------- */

export interface DashPopEvent { clip: string; line: string }
const POP = "apex:dash-pop";

/** Ask Dash to pop up for a moment: a short loop and one line. The host decides whether Dash is on. */
export function dashPop(clip: string, line: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DashPopEvent>(POP, { detail: { clip, line } }));
}

/** Shows Dash's pop-ups above the tab bar. Mount once; `on` follows the coach's Dash switch. */
export function DashPopHost({ on }: { on: boolean }) {
  const [pop, setPop] = useState<(DashPopEvent & { n: number }) | null>(null);
  useEffect(() => {
    if (!on) return;
    let n = 0;
    const show = (e: Event) => { const d = (e as CustomEvent<DashPopEvent>).detail; if (d) setPop({ ...d, n: ++n }); };
    window.addEventListener(POP, show);
    return () => window.removeEventListener(POP, show);
  }, [on]);
  useEffect(() => {
    if (!pop) return;
    const t = window.setTimeout(() => setPop(null), 3800);
    return () => window.clearTimeout(t);
  }, [pop]);
  if (!on || !pop || typeof document === "undefined") return null;
  // On the body, so the screen's scroll-reveal (which pauses animations until in view) never holds it back.
  return createPortal(
    <button key={pop.n} className="dash-pop" onClick={() => setPop(null)} aria-live="polite" aria-label={`Dash: ${pop.line}. Tap to close`}>
      <span className="dash-pop-clip"><DashClip clip={pop.clip} label="" /></span>
      <span className="dash-pop-copy"><small>Dash</small><b>{pop.line}</b></span>
    </button>,
    document.body,
  );
}
