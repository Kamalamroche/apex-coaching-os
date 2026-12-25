import { useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type Ref } from "react";
import { DASH_REWARDS, RARITY_NAMES, collectionLine, type DashBody, type DashLook, type DashLookId } from "@apex/core";
import { createPortal } from "react-dom";
import { drawApexMark } from "./brandMark";
import { Icons } from "./icons";
import { dashFx, type DashFx } from "./drinkSound";
import "./dash.css";

/* Dash, the APEX ostrich (9 Dec 2026). Original Higgsfield character in the website's grey studio.
   Clips are 5-second loops that start and end on the same frame, so moods change without a jump.
   Files: /dash/<clip>.mp4 with a /dash/<clip>.webp poster, /dash/look-<id>.webp for the collection. */

const clipSrc = (clip: string) => `/dash/${clip}.mp4`;
/** The see-through clip: colour on top, its matte underneath (13 Dec 2026), drawn by DashVideo. */
const alphaSrc = (clip: string) => `/dash/${clip}.alpha.mp4`;
/** Her first frame, cut out (RGBA). */
const posterSrc = (clip: string) => `/dash/${clip}.webp`;

/* Dash with no background. Browsers can't all play see-through video (iPhone Safari can't play WebM alpha), so each
   clip is an ordinary MP4 twice as tall: the picture on top, a black-and-white matte below. A small WebGL pass joins
   them on a canvas, so she stands straight on the app's own background in light and dark. No WebGL: the old clip. */
const VERT = "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
const FRAG = "precision mediump float;uniform sampler2D t;varying vec2 v;void main(){vec3 c=texture2D(t,vec2(v.x,v.y*.5)).rgb;float a=clamp((texture2D(t,vec2(v.x,.5+v.y*.5)).r-.03)/.97,0.,1.);gl_FragColor=vec4(min(c,vec3(a)),a);}";
let glOk: boolean | null = null;
const canGl = () => {
  if (glOk === null) { try { glOk = !!document.createElement("canvas").getContext("webgl", { premultipliedAlpha: true }); } catch { glOk = false; } }
  return glOk;
};

interface DashVideoProps { clip: string; loop?: boolean; preload?: "auto" | "metadata"; onEnded?: () => void; videoRef?: Ref<HTMLVideoElement>; onReady?: () => void }

/** One Dash clip, drawn without its background. Same events as a <video>: loop, onEnded, play() through videoRef. */
function DashVideo({ clip, loop = false, preload = "metadata", onEnded, videoRef, onReady }: DashVideoProps) {
  const ready = useRef(onReady);
  ready.current = onReady;
  const vid = useRef<HTMLVideoElement | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [plain, setPlain] = useState(() => typeof document === "undefined" || !canGl());
  const setRef = (el: HTMLVideoElement | null) => {
    vid.current = el;
    if (typeof videoRef === "function") videoRef(el);
    else if (videoRef) (videoRef as MutableRefObject<HTMLVideoElement | null>).current = el;
  };
  useEffect(() => {
    if (plain) return;
    const v = vid.current, c = cv.current;
    const gl = c?.getContext("webgl", { premultipliedAlpha: true, alpha: true });
    if (!v || !c || !gl) { setPlain(true); return; }
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // The colour half is already multiplied by the matte (premultiplied), which is what the canvas expects.
    let raf = 0, alive = true, first = true;
    const draw = () => {
      if (!alive) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const w = v.videoWidth, h = v.videoHeight / 2;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (first) { first = false; setDrawn(true); ready.current?.(); }
        } catch { alive = false; setPlain(true); return; }
      }
      const rv = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
      if (rv && !first) rv.call(v, draw); else raf = requestAnimationFrame(draw);
    };
    draw();
    // Free the GPU context only once the canvas has really gone (a remount of the same canvas keeps it).
    return () => { alive = false; cancelAnimationFrame(raf); window.setTimeout(() => { if (!c.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext(); }, 0); };
  }, [clip, plain]);
  if (plain) {
    return <video ref={setRef} src={clipSrc(clip)} poster={posterSrc(clip)} autoPlay muted loop={loop} playsInline preload={preload} aria-hidden="true" onEnded={onEnded} onError={onEnded} onLoadedData={() => ready.current?.()} />;
  }
  return (
    <>
      <video ref={setRef} className="dash-src" src={alphaSrc(clip)} autoPlay muted loop={loop} playsInline preload={preload} aria-hidden="true" onEnded={onEnded} onError={() => setPlain(true)} />
      {!drawn && <img src={posterSrc(clip)} alt="" />}
      <canvas ref={cv} className={drawn ? "" : "dash-wait"} aria-hidden="true" />
    </>
  );
}
interface ClipLayer { key: string; clip: string; loop: boolean; preload: "auto" | "metadata"; ready?: boolean }

/**
 * Smooth changes between clips (25 Dec 2026): the clip she was playing stays on screen until the next one has drawn
 * its first frame, then the new one fades in over it. No blank frame, no poster flash. Clips start and end on the same
 * standing pose, so most changes are invisible.
 */
function DashLayers({ layer, onEnded, videoRef }: { layer: ClipLayer; onEnded?: () => void; videoRef?: Ref<HTMLVideoElement> }) {
  const [stack, setStack] = useState<ClipLayer[]>([layer]);
  const ended = useRef(onEnded);
  ended.current = onEnded;
  useEffect(() => {
    setStack((s) => (s[s.length - 1]?.key === layer.key ? s : [...s.filter((x) => x.key !== layer.key && x.ready).slice(-1), { ...layer, ready: false }]));
  }, [layer.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (key: string) => {
    setStack((s) => s.map((x) => (x.key === key ? { ...x, ready: true } : x)));
    window.setTimeout(() => setStack((s) => { const i = s.findIndex((x) => x.key === key); return i > 0 ? s.slice(i) : s; }), 320);
  };
  const top = stack[stack.length - 1]?.key;
  return (
    <>
      {stack.map((l) => (
        <span key={l.key} className={`dash-layer${l.ready || stack.length === 1 ? " in" : ""}`}>
          <DashVideo clip={l.clip} loop={l.loop} preload={l.preload} videoRef={l.key === top ? videoRef : undefined}
            onEnded={l.key === top ? () => ended.current?.() : undefined} onReady={() => shown(l.key)} />
        </span>
      ))}
    </>
  );
}

/** A Laurel look ("gold") or a wardrobe piece from Dash's boxes ("kit-cape"). */
export const dashLookSrc = (id: DashLookId | string) => (id.startsWith("kit-") ? `/dash/${id}.webp` : `/dash/look-${id}.webp`);

const reduceMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Which tap and sound goes with which clip, and when in the clip it lands (ms). */
const DASH_FX: Record<string, DashFx> = { pills: "knock", thirsty: "sad", sleepy: "yawn", annoyed: "whoosh", chase: "whoosh", balance: "pop", statue: "faint", noodle: "sad", zoom: "whoosh", runin: "whoosh", runoff: "whoosh", dive: "dive", knock: "knock", rain: "sad", faint: "faint", dance: "cheer", bored: "yawn", spin: "whoosh", moonwalk: "whoosh", shake: "whoosh", strut: "pop", hop: "pop" };
const FX_DELAY: Record<string, number> = { shake: 900, hop: 700, annoyed: 2600, dive: 4100, faint: 900, knock: 600, runoff: 150, zoom: 200, runin: 200 };

const INTRO_KEY = "apex.dash.intro";
const introSeen = (intro: string) => { try { return localStorage.getItem(`${INTRO_KEY}.${intro}`) === new Date().toDateString(); } catch { return true; } };
const markIntro = (intro: string) => { try { localStorage.setItem(`${INTRO_KEY}.${intro}`, new Date().toDateString()); } catch { /* private mode */ } };

/**
 * One looping clip of Dash, or her still when motion is reduced. Cross-fades when the clip changes.
 * intro: a one-off entrance (a dive into the sand, a sprint back in) that plays once a day before the loop.
 */
/** A follow-up: after `after` ms on the loop, play `via` once, then stay on `clip` (bored, then she storms up and knocks). */
export interface DashThen { after: number; via: string; clip: string }

/** Her reactions when tapped, in turn (core dashPoke), with the sound that goes with each. */
const POKES: { clip: string; fx: DashFx }[] = [{ clip: "giggle", fx: "pop" }, { clip: "flex", fx: "pop" }, { clip: "peek", fx: "pop" }, { clip: "cheer", fx: "cheer" }, { clip: "shake", fx: "whoosh" }, { clip: "dance", fx: "cheer" }, { clip: "hop", fx: "pop" }, { clip: "wave", fx: "pop" }, { clip: "balance", fx: "pop" }];

export function DashClip({ clip, label, intro, introKey = intro, onDone, gags, then, poke = false, moves }: { clip: string; label: string; intro?: string; introKey?: string; onDone?: () => void; gags?: string[]; then?: DashThen; poke?: boolean; moves?: string[] }) {
  // Moves won from Dash's boxes join her tap reactions.
  const pokeList = moves?.length ? [...POKES, ...moves.filter((m) => !POKES.some((p) => p.clip === m)).map((clip) => ({ clip, fx: "cheer" as DashFx }))] : POKES;
  const still = reduceMotion();
  const pokes = useRef(0);
  const [entrance, setEntrance] = useState<string | null>(() => (intro && introKey && !still && !introSeen(introKey) ? intro : null));
  const [shown, setShown] = useState(clip);
  const plays = useRef(0);
  const [moved, setMoved] = useState<{ from: string; to: string } | null>(null);
  const target = moved && moved.from === clip ? moved.to : clip;
  const pending = useRef<string | null>(null);
  const ref = useRef<HTMLVideoElement>(null);
  // A new clip simply replaces the old one: DashLayers cross-fades once it is ready.
  useEffect(() => { if (target !== shown) setShown(target); }, [target, shown]);
  // The follow-up, once per clip change.
  const thenKey = then ? `${then.after}|${then.via}|${then.clip}` : "";
  useEffect(() => {
    if (!then || still || entrance || moved?.from === clip || shown !== clip) return;
    const t = window.setTimeout(() => { pending.current = then.clip; setEntrance(then.via); }, then.after);
    return () => window.clearTimeout(t);
  }, [thenKey, clip, shown, entrance, moved, still]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { ref.current?.play?.().catch(() => { /* autoplay blocked: the poster stays */ }); }, [shown, entrance]);
  // A tap and a small sound, in time with what she does: every entrance, and each funny loop once a day.
  const now = entrance ?? shown;
  useEffect(() => {
    const fx = DASH_FX[now];
    if (!fx || still) return;
    if (!entrance && !onDone) { const k = `fx.${now}`; if (introSeen(k)) return; markIntro(k); }
    const t = window.setTimeout(() => dashFx(fx), FX_DELAY[now] ?? 250);
    return () => window.clearTimeout(t);
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  const endEntrance = () => {
    if (entrance && introKey && entrance === intro) markIntro(introKey);
    // The follow-up ends on its new pose: switch straight to that loop, no fade.
    if (pending.current) { const to = pending.current; pending.current = null; setMoved({ from: clip, to }); setShown(to); }
    setEntrance(null);
  };
  // While she waits, a gag now and then (chasing her tail, balancing a dumbbell), then back to the loop.
  const gagList = gags?.join(",") ?? "";
  useEffect(() => {
    if (!gagList || still || entrance || then) return;
    const list = gagList.split(",");
    const t = window.setTimeout(() => setEntrance(list[Math.floor(Math.random() * list.length)] ?? null), 7000 + Math.random() * 8000);
    return () => window.clearTimeout(t);
  }, [gagList, entrance, still]);
  // Tap her and she reacts: a flex, a cheer, a dance... then back to what she was doing.
  const onPoke = () => {
    const p = pokeList[pokes.current++ % pokeList.length]!;
    dashFx(p.fx);
    try { navigator.vibrate?.(18); } catch { /* not supported */ }
    if (!still) setEntrance(p.clip);
  };
  // Each entrance gets its own layer key, so a second poke on the same move plays it again.
  const playNo = useMemo(() => (entrance ? ++plays.current : 0), [entrance]);
  const layerKey = entrance ? `intro-${entrance}-${playNo}` : `loop-${shown}`;
  const layer: ClipLayer = entrance ? { key: layerKey, clip: entrance, loop: false, preload: "auto" } : { key: layerKey, clip: shown, loop: !onDone, preload: "metadata" };
  const media = still ? <img src={posterSrc(shown)} alt="" /> : <DashLayers layer={layer} videoRef={ref} onEnded={entrance ? endEntrance : onDone} />;
  if (poke) {
    return (
      <button type="button" className={`dash-clip poke${entrance && pokeList.some((p) => p.clip === entrance) ? " poked" : ""}`} aria-label={`${label}. Tap Dash`} onClick={onPoke}>
        {media}
      </button>
    );
  }
  return (
    <div className="dash-clip" role="img" aria-label={label}>
      {media}
    </div>
  );
}

/** Poses that sit low in the frame (head in the sand, sitting): the stage grows taller so the caption never hides her. */
const LOW = new Set(["hide", "sad", "faint", "noodle"]);

/** Gags she plays now and then while waiting. */
/* 25 Dec 2026: new Higgsfield moves that start and end on her standing pose, so they flow straight out of the loop and back. */
const GAGS = ["shake", "strut", "giggle", "hop", "peek", "chase", "balance"];
/** Bored for a bit, then she gets annoyed, storms up to the glass and knocks. */
const BORED_THEN: DashThen = { after: 6000, via: "annoyed", clip: "knock" };

/** Today's Dash: the progress shown as a character. Tapping opens her page. */
export function DashStage({ clip, intro, mood, line, bodyLine, onOpen, chatter, moves }: { clip: string; intro?: string; mood: string; line: string; bodyLine: string; onOpen: () => void; chatter?: string[]; moves?: string[] }) {
  // Now and then she says something about the client's real day, then goes back to her main line.
  const lines = [line, ...(chatter ?? []).filter((l) => l !== line)];
  const [at, setAt] = useState(0);
  const key = lines.join("|");
  useEffect(() => { setAt(0); }, [key]);
  useEffect(() => {
    if (lines.length < 2 || reduceMotion()) return;
    const t = window.setInterval(() => setAt((n) => (n + 1) % lines.length), 6500);
    return () => window.clearInterval(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = lines[at % lines.length] ?? line;
  return (
    <button className={`dash-stage${LOW.has(clip) ? " low" : ""}`} onClick={onOpen} aria-label={`Dash: ${line} Open Dash`}>
      <DashClip clip={clip} intro={intro} gags={mood === "idle" ? [...GAGS, ...(moves ?? [])] : undefined} then={clip === "bored" ? BORED_THEN : undefined} label={`Dash the ostrich, ${mood}`} />
      <span className="dash-kick">Dash</span>
      <span className="dash-copy">
        <b key={said} className="dash-said" aria-live="polite">{said}</b>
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

/** Pick what's being drunk: a pill per drink, with its colour. */
export function DrinkPicker({ drinks, value, onChange }: { drinks: { id: string; label: string; colour: string; photo?: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="dv-drinks" role="radiogroup" aria-label="What are you drinking?">
      {drinks.map((d) => (
        <button key={d.id} role="radio" aria-checked={d.id === value} className={`dv-drink${d.id === value ? " on" : ""}`} onClick={() => onChange(d.id)}>
          {d.photo ? <img className="dv-drink-pic" src={d.photo} alt="" loading="lazy" /> : <i style={{ background: d.colour }} />}{d.label}
        </button>
      ))}
    </div>
  );
}

const BODY_NAMES: Record<DashBody, string> = { soft: "Soft", fit: "Fit", ripped: "Ripped" };

/** Dash's page: her body (streak), the looks to collect (Laurel ranks) and the share card. */
export function DashPage({ clip, line, body, bodyLine, looks, worn, onWear, onShare, onBack, owned, moves }: {
  clip: string; line: string; body: DashBody; bodyLine: string; looks: DashLook[]; worn: string;
  onWear: (id: string) => void; onShare: () => void; onBack: () => void;
  /** Rewards found in Dash's boxes (ids from core DASH_REWARDS). */
  owned?: string[]; moves?: string[];
}) {
  const [play, setPlay] = useState<string | null>(null);
  const bodies: DashBody[] = ["soft", "fit", "ripped"];
  const at = bodies.indexOf(body);
  return (
    <div className="dash-page" role="dialog" aria-modal="true" aria-label="Dash">
      <div className="dash-page-top">
        <button className="iconbtn" onClick={onBack} aria-label="Back"><Icons.back width={18} height={18} /></button>
        <span className="eyebrow">Your training buddy</span>
        <span style={{ width: 36 }} />
      </div>
      <div className="dash-hero"><DashClip key={play ?? "loop"} clip={play ?? clip} label="Dash the ostrich" poke moves={moves} onDone={play ? () => setPlay(null) : undefined} /><img className="dash-hero-look" src={dashLookSrc(worn)} alt="" /></div>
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

      {owned && (
        <section className="dash-sec" aria-label="Dash's wardrobe">
          <div className="sect"><h2 className="h3">Her wardrobe</h2><span className="tiny num">{collectionLine(owned)}</span></div>
          <p className="small">Finish Dash's daily quest to open a mystery box. Kit to dress her in, or a new move she does when you tap her.</p>
          <div className="dash-looks">
            {DASH_REWARDS.map((r) => {
              const has = owned.includes(r.id);
              const id = `kit-${r.id}`;
              const wearing = r.kind === "kit" && worn === id;
              return (
                <button key={r.id} className={`dash-look dash-kit ${r.rarity}${has ? "" : " locked"}${wearing ? " worn" : ""}`} disabled={!has}
                  onClick={() => (r.kind === "kit" ? onWear(id) : (window.scrollTo({ top: 0, behavior: "smooth" }), setPlay(r.clip!)))}
                  aria-pressed={r.kind === "kit" ? wearing : undefined} aria-label={has ? `${r.name}, ${RARITY_NAMES[r.rarity]}` : `Not found yet, ${RARITY_NAMES[r.rarity]}`}>
                  {has ? (r.kind === "kit" ? <img src={dashLookSrc(id)} alt="" /> : <img src={posterSrc(r.clip!)} alt="" />) : <span className="dash-kit-q" aria-hidden>?</span>}
                  {r.kind === "move" && has && <span className="dash-kit-play" aria-hidden><Icons.play width={12} height={12} /></span>}
                  <b>{has ? r.name : "Not found yet"}</b>
                  <small className="dash-rarity">{wearing ? "Wearing" : r.kind === "move" && has ? "Tap to play" : RARITY_NAMES[r.rarity]}</small>
                </button>
              );
            })}
          </div>
        </section>
      )}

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
export async function drawDashCard(opts: { picture: string; line: string; name: string; coach: string; site: string; stickers?: string[] }): Promise<HTMLCanvasElement> {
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
  // Stickers: repeats from Dash's boxes, stamped in a row on the picture.
  const stickers = (opts.stickers ?? []).slice(0, 4);
  for (let i = 0; i < stickers.length; i++) {
    try {
      const img = await loadImage(stickers[i]!);
      const r = 74, cx = W - 64 - r - i * (r * 2 + 18), cy = 64 + r;
      g.save();
      g.translate(cx, cy);
      g.rotate((i % 2 ? 6 : -6) * Math.PI / 180);
      g.fillStyle = "#F4F3F0";
      g.beginPath(); g.arc(0, 0, r + 8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
      const k = (r * 2.6) / Math.min(img.width, img.height);
      g.drawImage(img, -img.width * k / 2, -img.height * k * 0.36, img.width * k, img.height * k);
      g.restore();
    } catch { /* a missing sticker is skipped */ }
  }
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
    const show = (e: Event) => { const d = (e as CustomEvent<DashPopEvent>).detail; if (d) { setPop({ ...d, n: ++n }); dashFx("pop"); } };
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

const PEEK_KEY = "apex.dash.peek";
const peekDay = () => new Date().toDateString();
const peekHidden = (page: string) => { try { return localStorage.getItem(`${PEEK_KEY}.${page}`) === peekDay(); } catch { return false; } };

/** Dash's small moment at the top of a page: a live loop and one line. She runs in the first time each day;
    "Not now" sends her running off, and she stays off that page until tomorrow. */
export function DashPeek({ page, clip, intro, line, onOpen }: { page: string; clip: string; intro?: string; line: string; onOpen?: () => void }) {
  const [hidden, setHidden] = useState(() => peekHidden(page));
  const [leaving, setLeaving] = useState(false);
  if (hidden) return null;
  const gone = () => {
    try { localStorage.setItem(`${PEEK_KEY}.${page}`, peekDay()); } catch { /* private mode: hidden for this visit */ }
    setHidden(true);
  };
  const hide = () => { if (reduceMotion()) gone(); else setLeaving(true); };
  const body = (
    <>
      <span className="dash-peek-clip">
        {leaving
          ? <DashClip key="off" clip="runoff" label="Dash runs off" onDone={gone} />
          : <DashClip clip={clip} intro={intro ?? "runin"} introKey={intro ?? `runin.${page}`} label={`Dash the ostrich, ${clip}`} />}
      </span>
      <span className="dash-peek-copy"><small>Dash</small><b>{leaving ? "See you tomorrow." : line}</b></span>
    </>
  );
  return (
    <div className={`dash-peek${leaving ? " leaving" : ""}`} role="note">
      {onOpen ? <button className="dash-peek-main" onClick={onOpen}>{body}</button> : <div className="dash-peek-main">{body}</div>}
      {!leaving && <button className="dash-peek-x" onClick={hide} aria-label="Hide Dash here until tomorrow"><Icons.close width={14} height={14} /></button>}
    </div>
  );
}
