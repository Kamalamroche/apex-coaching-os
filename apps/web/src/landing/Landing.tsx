import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ApexLogo, Icons } from "@apex/ui";
import { BANNER, CLIENT_POINTS, FEATURE_SCREENS, WALL_PHOTOS, STAGE_SCENES, FAQ, END_POSTER, END_VIDEO, LABELS, PLANS, SHOP_INSIDE, SHOP_MEDIA, STEPS, TOUR, CHAPTERS, REEL, WHY } from "./content";
import { DECK, PosterDeck } from "./Posters";

/** Reel banner: a colour card with the pitch, and a brown panel with one huge white word, (WORD)( )ING, whose window
    shows bright athlete pictures. Every 3.2 s the next picture slides in and the word (COACHING, LIFTING, STRETCHING,
    BOXING, SPRINTING), the card colour and the labels change with it. Cycles only while on screen.
    Reduced motion: the pictures still change, without sliding or rippling. */
/** Seconds into the morph film when each athlete has half turned into the next (measured from the backdrop colour).
    Entry k is the moment REEL[k + 1] takes over; the film then loops back to REEL[0]. */
const REEL_MORPHS = [1.75, 10.26, 14.94, 21.7, 27.62];
const reelAt = (t: number) => { let k = 0; for (const at of REEL_MORPHS) if (t >= at) k++; return k % REEL.length; };

function Reel() {
  const [on, setOn] = useState(0);
  const [still] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") { setSeen(true); return; }
    const io = new IntersectionObserver((es) => setSeen(es.some((e) => e.isIntersecting)), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const vid = useRef<HTMLVideoElement>(null);
  const [film, setFilm] = useState(false);
  /* reduced motion: the stills change slowly on a timer. Otherwise one looping film of the athletes morphing into each other
     plays in the window, and the word, colour and labels follow the film's clock so they change mid-morph. */
  useEffect(() => {
    if (!seen || !still) return;
    const t = window.setInterval(() => { setMoved(true); setOn((x) => (x + 1) % REEL.length); }, 6000);
    return () => window.clearInterval(t);
  }, [still, seen]);
  useEffect(() => {
    const v = vid.current;
    if (!v || still) return;
    if (!seen) { v.pause(); return; }
    void v.play().catch(() => {});
    let raf = 0;
    const tick = () => {
      const k = reelAt(v.currentTime);
      setOn((x) => { if (x !== k) setMoved(true); return k; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still, seen]);
  const n = REEL.length;
  const m = REEL[on] ?? REEL[0]!;
  const prev = (on + n - 1) % n;
  const letters = (text: string, from: number) => [...text].map((ch, j) => <i key={j} style={{ "--j": from + j } as CSSProperties}>{ch}</i>);
  const lines = ["You write", "the plan.", "They train", "with you."];
  return (
    <section className={`lp-reel ${seen && !still ? "live" : ""}`} ref={ref} style={{ "--tone": m.tone } as CSSProperties} aria-labelledby="lp-reel-h">
      <div className="lp-wrap lp-reel-grid">
        <div className="lp-reel-card" data-reveal>
          <h2 className="lp-reel-h" id="lp-reel-h">
            {lines.map((l, k) => <span key={l} style={{ "--k": k } as CSSProperties}><span>{l}</span></span>)}
          </h2>
          <p className="lp-reel-p">Programmes, check-ins, progress and payments in one place. Your clients get an app that opens on today's session. You stay in charge of the training.</p>
          <a className="lp-reel-go" href="/coach/">
            <span className="lp-reel-go-dot" aria-hidden="true"><Icons.forward width={18} height={18} /></span>
            <span>Start free</span>
          </a>
        </div>
        <div className="lp-reel-panel" data-reveal>
          <span className="lp-reel-tag tl" aria-hidden="true"><b>{String(on + 1).padStart(2, "0")}</b> / {String(n).padStart(2, "0")}<br />{m.label}</span>
          <span className="lp-reel-tag tr" aria-hidden="true">Every way<br />you coach</span>
          <div className="lp-reel-ghost" aria-hidden="true">
            {REEL.map((w, k) => <span key={w.id} className={k === on ? "on" : k === prev ? "out" : ""} style={{ "--g": w.word.length + 3 } as CSSProperties}>{w.word}ING</span>)}
          </div>
          <p className="lp-reel-word" aria-live="polite" aria-label={`${m.word.toLowerCase()}ing`}>
            <span className="lp-reel-left" aria-hidden="true">
              {moved && <span className="lp-reel-seg gone" key={`out${prev}-${on}`}>{letters((REEL[prev] ?? m).word, 0)}</span>}
              <span className="lp-reel-seg in" key={`in${on}`}>{letters(m.word, 0)}</span>
            </span>
            <span className="lp-reel-stack" aria-hidden="true">
              <span className="lp-reel-arch" key={`a${on}`} />
              <span className="lp-reel-arch line" key={`l${on}`} />
              <span className="lp-reel-win">
                {!still && <video ref={vid} className={film ? "film on" : "film"} src="/site/reel-morph.mp4" poster={REEL[0]?.photo} muted loop playsInline preload="metadata" onPlaying={() => setFilm(true)} />}
                {REEL.map((w, k) => (
                  <img key={w.id} className={k === on ? "on" : k === prev && moved ? "out" : ""} src={w.photo} width={900} height={1200} alt="" loading={k < 2 ? "eager" : "lazy"} />
                ))}
              </span>
            </span>
            <span className="lp-reel-ing" aria-hidden="true">{letters("ING", 0)}</span>
          </p>
          <span className="lp-reel-tag bl" aria-hidden="true">Built by a working coach</span>
          <span className="lp-reel-tag br" aria-hidden="true">Free for 3 clients</span>
        </div>
      </div>
    </section>
  );
}

/** "Why APEX": three colour panels side by side (stacked on phones). One is open; the others fold to slim strips.
    Timed like the reference: each slide takes about half a second. The first panel opens in two beats: it opens with
    its picture over the title, holds, then the picture glides right to show the words. The others open in one beat.
    A click or tap opens a panel; tapping the open first panel plays its second beat. The open panel's film plays. */
/** "Every feature": a phone (in place of a picture, moving like the other panels' art) where real APEX screens drop in one by one into a loose stack, then are
    pulled down into the APEX mark at the foot of the screen and come back out. Pure CSS keyframes, so it restarts each
    time the panel opens and stays a still stack for reduced motion. */
function FeatureStack({ on, still }: { on: boolean; still: boolean }) {
  const vid = useRef<HTMLVideoElement | null>(null);
  /* the film starts from its first card each time the panel opens, and rests while another panel is open */
  useEffect(() => {
    const v = vid.current; if (!v) return;
    if (on) { v.currentTime = 0; void v.play().catch(() => {}); } else v.pause();
  }, [on]);
  return (
    <div className="lp-fs" aria-hidden="true">
      <span className="lp-fs-btn l1" /><span className="lp-fs-btn l2" /><span className="lp-fs-btn r1" />
      <div className="lp-fs-screen">
        {still ? <img src="/site/why-features-phone.webp" alt="" loading="lazy" />
          : <video ref={vid} src="/site/why-features-phone.mp4" poster="/site/why-features-phone.webp" muted loop playsInline preload="metadata" />}
        <span className="lp-fs-bar"><b>9:41</b><i /></span>
        <span className="lp-fs-island" />
      </div>
    </div>
  );
}

/** "Simple for your clients" banner: the moving screen wall runs behind, and after a short intro each client point
    plays a scene on a panel that grows out of the wall (after Kamal's reference video) where a Higgsfield colour photo settles, a real app screen rises in a phone and cards cut from the app slide in.
    Tabs advance on their own while the stage is on screen; a click jumps to a scene. Still for reduced motion. */
const STAGE_MS = 6500;
function ClientStage() {
  const [on, setOn] = useState(-1);
  const [live, setLive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setLive(!!e?.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { if (on < 0) setOn(0); return; }
    if (!live) return;
    const t = setTimeout(() => setOn((i) => (i + 1) % STAGE_SCENES.length), on < 0 ? 2400 : STAGE_MS);
    return () => clearTimeout(t);
  }, [on, live]);
  const s = on >= 0 ? STAGE_SCENES[on] : undefined;
  return (
    <div className="lp-stage" ref={ref} data-reveal>
      <div className={live ? "is-live" : undefined}>
      <div className="lp-stage-view">
        <ScreenWall />
        {s && <div className="lp-stage-scene" key={on} aria-hidden="true" style={{ "--at": `${s.at}%` } as CSSProperties}>
          <img className="lp-stage-bg" src={s.bg} alt="" />
          <div className={`lp-stage-set${s.phones.length > 1 ? " is-fan" : ""}`}>
            {s.phones.map((p, i) => (
              <div className="lp-stage-phone" key={p} style={{ "--i": i, "--n": s.phones.length } as CSSProperties}><img src={p} alt="" /></div>
            ))}
            {s.cards.map((c, i) => (
              <img className="lp-stage-card" key={c.src} src={c.src} alt=""
                style={{ "--x": `${c.x}%`, "--y": `${c.y}%`, "--w": `${c.w * 1.85}%`, "--i": i } as CSSProperties} />
            ))}
            <p className="lp-stage-chip"><span>{s.chip[0]}</span>{s.chip[1]}</p>
          </div>
        </div>}
      </div>
      <ul className="lp-stage-tabs" role="tablist">
        {CLIENT_POINTS.map((p, i) => (
          <li key={p.title}>
            <button type="button" role="tab" aria-selected={i === on} className={i === on ? "on" : ""} onClick={() => setOn(i)}>
              <span className="lp-stage-bar"><i key={on} /></span>
              <IconTile icon={p.icon} />
              <strong>{p.title}</strong>
              <span className="lp-stage-body">{p.body}</span>
            </button>
          </li>
        ))}
      </ul>
      </div>
    </div>
  );
}

/** "Simple for your clients": a dark stage where real client app screens sit on a tilted wall, after Kamal's reference video.
    Six columns glide upward at different speeds (each list is doubled so the loop is seamless) under a slow breathing
    zoom. The wall is decoration; the labels are listed for screen readers. Still for reduced motion. */
/* Five columns of eight cards, photo and app screen in turn; no card repeats inside a column. */
const WALL_COLS = Array.from({ length: 5 }, (_, c) => Array.from({ length: 8 }, (_, j) => {
  const k = j >> 1;
  return (c + j) % 2 === 0
    ? { ...WALL_PHOTOS[(c * 5 + k * 3) % WALL_PHOTOS.length]!, app: false }
    : { src: FEATURE_SCREENS[(c * 4 + k * 5) % FEATURE_SCREENS.length]!.src, app: true, k: "", v: "" };
}));
function ScreenWall() {
  return (
    <div className="lp-wall" data-reveal>
      <ul className="lp-sr">{FEATURE_SCREENS.map((s) => <li key={s.label}>{s.label}</li>)}</ul>
      <div className="lp-wall-plane" aria-hidden="true">
        {WALL_COLS.map((col, ci) => (
          <div className="lp-wall-col" key={ci} style={{ "--i": ci } as CSSProperties}>
            <div className="lp-wall-run">
              {[...col, ...col].map((card, j) => (
                <figure className={`lp-wall-card${card.app ? " is-app" : ""}`} key={j}><img src={card.src} alt="" loading="lazy" />{card.k && <figcaption className="lp-wall-tag"><span>{card.k}</span>{card.v}</figcaption>}</figure>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WhyDeck() {
  const [on, setOn] = useState(0);
  const [step, setStep] = useState(1);
  const [seen, setSeen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [still] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const ref = useRef<HTMLDivElement>(null);
  const films = useRef<(HTMLVideoElement | null)[]>([]);
  /* the panel that just closed plays its words out to the left; set before paint so its words never blink */
  const last = useRef(0);
  const [off, setOff] = useState(-1);
  useLayoutEffect(() => { if (last.current !== on) { setOff(last.current); last.current = on; } }, [on]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") { setSeen(true); return; }
    const io = new IntersectionObserver((es) => setSeen(es.some((e) => e.isIntersecting)), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const open = (k: number) => {
    if (k === on) { if (step === 1) setStep(2); return; }
    setOn(k); setStep(k === 0 ? 1 : 2);
  };
  useEffect(() => {
    if (!seen || paused || still) return;
    const first = on === 0 && step === 1;
    const t = window.setTimeout(() => {
      if (first) setStep(2);
      else { const n = (on + 1) % WHY.length; setOn(n); setStep(n === 0 ? 1 : 2); }
    /* The phone film runs about 8 s: the first panel's two beats share that time (1.9 s over the title, then the rest) */
    }, WHY[on]?.id === "features" ? (first ? 1900 : on === 0 ? 6200 : 8100) : first ? 1900 : on === 0 ? 2500 : 2100);
    return () => window.clearTimeout(t);
  }, [seen, paused, still, on, step]);
  useEffect(() => {
    films.current.forEach((v, k) => { if (!v) return; if (k === on && seen) void v.play().catch(() => {}); else v.pause(); });
  }, [on, seen]);
  return (
    <div className={`lp-why ${seen ? "live" : ""} ${step === 1 && !still ? "s1" : ""}`} ref={ref} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {WHY.map((w, k) => (
        <article key={w.id} className={`lp-why-p ${w.id} ${k === on ? "on" : k === off ? "off" : ""}`} aria-label={`${w.title.join(" ")}`}>
          <div className="lp-why-media" aria-hidden="true">
            {w.id === "features" ? <FeatureStack on={k === on} still={still} /> : <img src={w.still} width={1200} height={1200} alt="" loading="lazy" />}
            {!still && w.film && <video ref={(v) => { films.current[k] = v; }} src={w.film} muted loop playsInline preload={seen ? "auto" : "none"} />}
          </div>
          <button type="button" className="lp-why-open" onClick={() => open(k)} aria-expanded={k === on} aria-label={`Open ${w.side}`}>
            <span className="lp-why-dot"><Icons.play width={13} height={13} /></span>
          </button>
          <div className="lp-why-top"><b>{String(k + 1).padStart(2, "0")}</b><small>Why APEX</small></div>
          <span className="lp-why-side" aria-hidden="true">{w.side}</span>
          <div className="lp-why-body">
            <h3 className="lp-why-h">{w.title.map((l, j) => <span key={l} style={{ "--k": j } as CSSProperties}><span>{l}</span></span>)}</h3>
            <p>{w.body}</p>
            <dl className="lp-why-facts">{w.facts.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
          </div>
        </article>
      ))}
    </div>
  );
}

/** The chapters in one row (Kamal, 29 Nov): pictures turning on the left, the matching words on the right, changing
    together. Keeps moving by itself; pauses only while a visitor rests the mouse on it or holds a finger on it to read,
    and off screen. The numbers jump to a chapter.
    Reduced motion shows the first chapter still. GrowPoster stays in Posters.tsx, unused. */
const CHAPTER_MS = 4000;
/* the first turn comes sooner: visitors already saw it while scrolling in */
const FIRST_MS = 3000;
function ChapterDeck() {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [seen, setSeen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const n = Math.min(CHAPTERS.length, DECK.length);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || held || stopped || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const t = window.setTimeout(() => setAt((a) => (a + 1) % n), first.current ? FIRST_MS : CHAPTER_MS);
    first.current = false;
    return () => clearTimeout(t);
  }, [at, seen, held, stopped, n]);
  return (
    <div ref={ref} className={`lp-wrap lp-chapter lp-cdeck ${held || stopped ? "held" : ""}`} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHeld(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setHeld(false); }}
      onPointerDown={(e) => { if (e.pointerType !== "mouse") setHeld(true); }}
      onPointerUp={(e) => { if (e.pointerType !== "mouse") setHeld(false); }}
      onPointerCancel={() => setHeld(false)}>
      <div className="lp-cdeck-art"><PosterDeck at={at} /></div>
      <div className="lp-cdeck-side">
        <div className="lp-cdeck-nums" role="tablist" aria-label="Chapters">
          {CHAPTERS.slice(0, n).map((c, i) => (
            <button key={c.id} type="button" role="tab" aria-selected={i === at} className={i === at ? "on" : ""} onClick={() => setAt(i)}>
              {String(i + 1).padStart(2, "0")}<i key={`${at}${held}${stopped}`} style={{ "--d": `${at === 0 && first.current ? FIRST_MS : CHAPTER_MS}ms` } as CSSProperties} />
            </button>
          ))}
          <button type="button" className="lp-cdeck-play" onClick={() => setStopped((v) => !v)} aria-label={stopped ? "Play the chapters" : "Pause the chapters"}>
            {stopped ? <Icons.play width={14} height={14} aria-hidden="true" /> : <Icons.pause width={14} height={14} aria-hidden="true" />}
            <span>{stopped ? "Play" : "Pause"}</span>
          </button>
        </div>
        <div className="lp-cdeck-copy" aria-live="polite">
          {CHAPTERS.slice(0, n).map((c, i) => (
            <div key={c.id} className={`lp-chapter-copy ${i === at ? "on" : ""}`} aria-hidden={i !== at}>
              <span className="lp-kick"><i>{String(i + 1).padStart(2, "0")}</i>{c.kicker}</span>
              <h3 className="lp-h2">{c.title}</h3>
              <p>{c.body}</p>
              <ul>{c.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Public website at /. Sign-in and demos live at /start/, /coach/ and /client/.
   Ember look: black pages, deep maroon cards, one red-orange accent, and a full-screen banner video of the
   APEX light pyramid in red particles, where the logo erupts from inside it like molten fire. Copy and data live in content.ts. Only features that exist today are sold. */

/** Full-bleed looping video with its poster frame. Reduced motion shows the still instead. */
function PyramidVideo({ className, src, small, poster, still: stillSrc, stillSmall }: { className: string; src: string; small?: string; poster: string; still?: string; stillSmall?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver !== "function") return;
    /* pause when off screen, so the banner and the closing section never play at the same time */
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) void v.play().catch(() => {}); else v.pause(); });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  if (still || !src) return (
    <picture>
      {stillSmall && <source srcSet={stillSmall} media="(max-width: 760px)" />}
      <img className={className} src={stillSrc ?? poster} alt="" aria-hidden="true" />
    </picture>
  );
  return (
    <video ref={ref} className={className} poster={poster} autoPlay muted loop playsInline preload="metadata" aria-hidden="true">
      {small && <source src={small} type="video/mp4" media="(max-width: 760px)" />}
      <source src={src} type="video/mp4" />
    </video>
  );
}

/** Banner v3: the grey studio film with live words. The film scrolls DOWN from scene to scene; the number, title
    and words follow it, read from the video clock so they never drift. Reduced motion: the first scene, still. */
function StudioBanner() {
  const vid = useRef<HTMLVideoElement>(null);
  const [still] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(0);
  const S = BANNER.scenes;
  useEffect(() => {
    const v = vid.current;
    if (!v || still) return;
    let raf = 0;
    const tick = () => {
      const t = v.currentTime % BANNER.length;
      let i = 0;
      /* each scene's words leave .5 s before the next scene settles, and arrive as it lands */
      for (let k = 0; k < S.length; k++) if (t >= S[k]!.at - 0.15) i = k;
      const next = S[(i + 1) % S.length]!.at || BANNER.length;
      setAt(t > next - 1.6 ? -1 - i : i);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const io = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([e]) => { if (e?.isIntersecting) void v.play().catch(() => {}); else v.pause(); })
      : null;
    io?.observe(v);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [still, S]);
  const cur = at < 0 ? -1 - at : at;
  return (
    <section className="lp-hero lp-studio" id="top">
      <div className="lp-studio-media">
        {still ? <img src={BANNER.poster} alt="" aria-hidden="true" />
          : <video ref={vid} poster={BANNER.poster} autoPlay muted loop playsInline preload="auto" aria-hidden="true">
              <source src={BANNER.small} type="video/mp4" media="(max-width: 760px)" />
              <source src={BANNER.video} type="video/mp4" />
            </video>}
      </div>
      <h1 className="lp-sr">Coaching software for trainers who design the training</h1>
      <div className="lp-wrap lp-studio-stage">
        {S.map((s, i) => (
          <div key={s.n} className={`lp-studio-copy ${s.side} ${i === cur ? (at < 0 ? "out" : "on") : ""}`} aria-hidden={i !== cur}>
            <span className="lp-studio-n">{s.n}</span>
            <h2 className="lp-studio-t">{s.title}</h2>
            <p>{s.body}</p>
          </div>
        ))}
      </div>
      <div className="lp-wrap lp-studio-foot">
        <ul className="lp-studio-pts" key={cur}>
          {S[cur]!.points.map((p, k) => <li key={p} style={{ animationDelay: `${0.12 + k * 0.07}s` }}><i>0{k + 1}</i>{p}</li>)}
        </ul>
        <div className="lp-ctas">
          <a className="lp-link" href="/coach/?demo">Try the demo</a>
          <Cta href="/coach/">Start free</Cta>
        </div>
      </div>
      <ol className="lp-studio-dots" aria-hidden="true">{S.map((s, i) => <li key={s.n} className={i === cur ? "on" : ""} />)}</ol>
    </section>
  );
}

/** Fade sections in once as they scroll into view. Off for reduced motion (handled in CSS). */
function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".lp [data-reveal]"));
    if (typeof IntersectionObserver !== "function") {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

/** The header turns solid once the page scrolls. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return scrolled;
}

const NAV = [
  { href: "#product", label: "Product" },
  { href: "#clients", label: "Client app" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
  { href: "/trainers/", label: "Find a trainer" },
];

/** Red call to action with the arrow tile, used across the page. */
/* Pricing as a product page (Kamal's video IMG_7943, 7 Dec 2026): a dark card with a picture grid and the plan name,
   then the buying column. Picking a plan relights the grid (one tile per client, 50 max) and slides the name in. */
/* 3D icon tiles (7 Dec 2026, from Kamal's icon-set picture IMG_8001): matte off-white clay tiles with one small
   black object each, rendered once by Higgsfield (job 23d24e57) and cut out to /site/icons/ic-*.webp. Map from the
   Lucide icon names used in content.ts to the tile pictures. */
/** Client-point icon: a dark ink tile with a white line icon, in the site's own colours (Kamal, 7 Dec 2026). */
function IconTile({ icon }: { icon: keyof typeof Icons }) {
  const I = Icons[icon];
  return <span className="lp-itile" aria-hidden="true"><I width={22} height={22} strokeWidth={1.6} /></span>;
}

function PriceShop() {
  const [pick, setPick] = useState(() => Math.max(0, PLANS.findIndex((p) => p.featured)));
  const p = PLANS[pick] ?? (PLANS[0] as (typeof PLANS)[number]);
  const free = p.price === "£0";
  return (
    <div className="lp-shop-wrap">
    <div className="lp-shop-tabs" role="tablist" aria-label="Plans">
      {PLANS.map((q, i) => (
        <button key={q.name} type="button" role="tab" aria-selected={i === pick} className={i === pick ? "on" : ""} onClick={() => setPick(i)}>
          {q.name}<small>{q.price === "£0" ? "Free" : `${q.price}/mo`}</small>
        </button>
      ))}
    </div>
    <div className="lp-shop">
      <div className="lp-shop-card" aria-hidden="true">
        <div className="lp-shop-top">
          <p>Coaching software for trainers who write the plan.</p>
          <p>Programmes, clients, food, check-ins and payments. Every feature on every plan.</p>
          <span key={p.tag}>{p.tag}</span>
        </div>
        <ol className="lp-shop-dots">{PLANS.map((q, i) => <li key={q.name} className={i === pick ? "on" : ""}>{String(i + 1).padStart(2, "0")} {q.name}</li>)}</ol>
        <h3 className="lp-shop-name" key={`n-${p.name}`}><span>{p.name} plan</span><span>{p.clients.replace("Up to ", "")}</span></h3>
        <ul className="lp-shop-grid" key={`g-${p.name}`}>
          {Array.from({ length: 50 }, (_, i) => (
            <li key={i} className={i < p.lit ? "on" : ""} style={{ "--x": i % 5, "--y": Math.floor(i / 5), "--d": `${(i % 5) * 18 + Math.floor(i / 5) * 26}ms` } as CSSProperties} />
          ))}
        </ul>
      </div>
      <div className="lp-shop-buy">
        <h2 className="lp-shop-title">APEX {p.name} plan ({p.clients.toLowerCase()})</h2>
        <p className="lp-shop-price"><b>{p.price}.00</b> <small>a month</small></p>
        <div className="lp-shop-plans" role="radiogroup" aria-label="Plans">
          {PLANS.map((q, i) => (
            <button key={q.name} type="button" role="radio" aria-checked={i === pick} className={i === pick ? "on" : ""} onClick={() => setPick(i)}>
              <i aria-hidden="true" />
              <span><b>{q.name}</b><small>{q.clients}</small></span>
              <em>{q.price}<small>/mo</small></em>
              {q.featured && <u>Most popular</u>}
            </button>
          ))}
        </div>
        <a className="lp-shop-go" href="/coach/">{free ? "Start free" : `Choose ${p.name}`}</a>
        <div className="lp-shop-note">
          <b>Free to start. Every feature on every plan.</b>
          <p>{p.note} Plans only differ in how many active clients you coach.</p>
        </div>
        <div className="lp-shop-block">
          <h4 className="lp-shop-h"><Icons.plates width={16} height={16} /> What's inside</h4>
          <p>Everything a personal trainer needs to coach in person and online: programmes, clients, food, check-ins, messages and payments, in one calm app.</p>
        </div>
        <div className="lp-shop-block">
          <h4 className="lp-shop-h"><Icons.clients width={16} height={16} /> Built by a working coach</h4>
          <p>Designed around how trainers really write plans and run their week, so you spend your time coaching instead of on admin.</p>
        </div>
        <ul className="lp-shop-inside">
          {SHOP_INSIDE.map((x) => <li key={x.title}><Icons.check width={13} height={13} /><span><b>{x.title}</b> – {x.body}</span></li>)}
        </ul>
        <dl className="lp-shop-meta">
          <div><dt><Icons.clients width={15} height={15} /> Clients:</dt><dd>{p.clients}</dd></div>
          <div><dt><Icons.calendar width={15} height={15} /> Billing:</dt><dd>Monthly, cancel any time</dd></div>
        </dl>
        <p className="lp-shop-trust"><Icons.spark width={15} height={15} /> Nothing reaches a client until you approve it.</p>
        <details className="lp-shop-more">
          <summary><Icons.plus width={14} height={14} /> More info about plans</summary>
          <ul>
            {PLANS.map((q) => <li key={q.name}><b>{q.name}</b> {q.price} a month, {q.clients.toLowerCase()}. {q.note}</li>)}
          </ul>
        </details>
        <ul className="lp-shop-media">
          {SHOP_MEDIA.map((m) => (
            <li key={m.src}>
              <img src={m.src} alt={m.alt} loading="lazy" />
            </li>
          ))}
        </ul>
      </div>
    </div>
    </div>
  );
}

function Cta({ href, children }: { href: string; children: string }) {
  return (
    <a className="lp-cta" href={href}>
      <span className="lp-cta-tile" aria-hidden="true"><Icons.forward width={14} height={14} /></span>
      <span className="lp-cta-label">{children}</span>
    </a>
  );
}

export function Landing() {
  useReveal();
  const scrolled = useScrolled();
  const [menu, setMenu] = useState(false);

  return (
    <div className="lp">
      <header className={`lp-top ${scrolled || menu ? "solid" : "on-studio"}`}>
        <div className="lp-wrap lp-bar">
          <a href="/" className="lp-logo" aria-label="APEX home"><ApexLogo height={26} /></a>
          <nav className="lp-nav" aria-label="Sections">
            {NAV.map((n) => <a key={n.href} href={n.href}>{n.label}</a>)}
            <a href="/start/">Sign in</a>
          </nav>
          <div className="lp-bar-acts">
            <a className="lp-btn solid" href="/coach/">Start free</a>
            <button className="lp-menu" aria-expanded={menu} aria-controls="lp-drawer" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((m) => !m)}>
              <i /><i />
            </button>
          </div>
        </div>
        {menu && (
          <nav id="lp-drawer" className="lp-drawer" aria-label="Menu">
            {NAV.map((n) => <a key={n.href} href={n.href} onClick={() => setMenu(false)}>{n.label}</a>)}
            <a href="/start/" onClick={() => setMenu(false)}>Sign in</a>
          </nav>
        )}
      </header>

      <main>
        {/* ---------- banner ---------- */}
        <StudioBanner />

        {/* ---------- statement ---------- */}
        <section className="lp-sec" id="about">
          <div className="lp-wrap lp-statement">
            <div className="lp-statement-copy" data-reveal>
              <span className="lp-chip">Why APEX</span>
              <p className="lp-big"><b>Built by a working coach,</b> APEX puts programmes, clients, nutrition and the business side in one calm place, so you spend your time coaching instead of on admin.</p>
              <p className="lp-small">Every feature on every plan. 654 exercises with cues and steps. Nothing reaches a client until you say so.</p>
            </div>
            {/* The three Why APEX panels sit where the DAY 01 poster was, beside the statement. */}
            <WhyDeck />
          </div>
        </section>

        {/* ---------- product cards ---------- */}
        <section className="lp-sec" id="product">
          <div className="lp-wrap">
            <header className="lp-head" data-reveal>
              <h2 className="lp-h2">One place for the whole job</h2>
              <p>Everything you do in a coaching week, from the first programme to the monthly invoice.</p>
            </header>
          </div>
          <ChapterDeck />
        </section>

        {/* ---------- reel banner ---------- */}
        <Reel />

        {/* ---------- feature list (programme builder, clients, nutrition, business) ---------- */}
        <section className="lp-sec lp-sec-index">
          <div className="lp-wrap">
            <ul className="lp-index" data-reveal>
              {TOUR.filter((t) => t.id !== "brief" && t.id !== "client").map((t) => {
                return (
                  <li key={t.id}>
                    <IconTile icon={t.icon} />
                    <h3>{t.tab}</h3>
                    <p>{t.body}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ---------- pricing ---------- */}
        <section className="lp-sec" id="pricing">
          <div className="lp-wrap">
            <PriceShop />
          </div>
        </section>

        {/* ---------- client app ---------- */}
        <section className="lp-sec" id="clients">
          <div className="lp-wrap">
            <header className="lp-head lp-alive" data-reveal>
              <h2 className="lp-h2" aria-label="Simple for your clients">
                {"Simple for your clients".split(" ").map((w, i) => (
                  <span className="lp-w" aria-hidden="true" key={w} style={{ "--i": i } as CSSProperties}>{w}</span>
                ))}
              </h2>
              <p>They see the session you wrote, the habits you set and the progress they are making.</p>
            </header>
            <ClientStage />
          </div>
        </section>

        {/* ---------- coach in control ---------- */}
        <section className="lp-sec">
          <div className="lp-wrap lp-split">
            <header className="lp-head left" data-reveal>
              <span className="lp-chip">You stay in charge</span>
              <h2 className="lp-h2">Smart help that never coaches around you</h2>
              <p>APEX reads the numbers and points out what changed. Every output says exactly what it is, and nothing reaches a client until you accept it.</p>
            </header>
            <ol className="lp-flow" data-reveal>
              {LABELS.map((l, i) => (
                <li key={l.kind} className={i === LABELS.length - 1 ? "end" : ""}>
                  <span className="lp-tag">{l.kind}</span>
                  <p>{l.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section className="lp-sec" id="how">
          <div className="lp-wrap">
            <div className="lp-chapter flip">
              <div data-reveal><figure className="lp-photo"><img src="/site/how-setup.webp" alt="A personal trainer in headphones relaxes in a lounge chair by big windows, setting up client plans on his laptop" loading="lazy" /></figure></div>
              <div className="lp-chapter-copy" data-reveal>
                <span className="lp-kick">Built at HELIX</span>
                <h2 className="lp-h2">Up and running in an afternoon</h2>
                <ol className="lp-steps">
                  {STEPS.map((st) => (
                    <li key={st.n}>
                      <span className="lp-n">{st.n}</span>
                      <div><h3>{st.title}</h3><p>{st.body}</p></div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section className="lp-sec" id="faq">
          <div className="lp-wrap lp-split">
            <header className="lp-head left" data-reveal>
              <span className="lp-chip">Questions</span>
              <h2 className="lp-h2">Good to know</h2>
              <div className="lp-faq-pic"><figure className="lp-photo"><img src="/site/faq-client.webp" alt="A client rests against a concrete wall and smiles at her coach's message on her phone" loading="lazy" /></figure></div>
            </header>
            <div className="lp-faq">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}<Icons.plus width={18} height={18} aria-hidden="true" /></summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- closing banner ---------- */}
        <section className="lp-end">
          <PyramidVideo className="lp-media" src={END_VIDEO} poster={END_POSTER} />
          <div className="lp-wrap lp-end-copy" data-reveal>
            <h2 className="lp-h2">Your next client deserves your best coaching</h2>
            <div className="lp-ctas">
              <Cta href="/coach/">Start free</Cta>
              <a className="lp-link" href="/client/?demo">See the client app</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-grid">
          <div className="lp-foot-brand">
            <a href="/" className="lp-logo" aria-label="APEX home"><ApexLogo height={22} /></a>
            <p>Coaching software for personal trainers. Made at HELIX.</p>
          </div>
          <nav aria-label="Product">
            <h3>Product</h3>
            <a href="#product">Coach app</a>
            <a href="#clients">Client app</a>
            <a href="#pricing">Pricing</a>
            <a href="/coach/?demo">Coach demo</a>
            <a href="/client/?demo">Client demo</a>
          </nav>
          <nav aria-label="Get started">
            <h3>Get started</h3>
            <a href="/coach/">Start free</a>
            <a href="/start/">Sign in</a>
            <a href="/trainers/">Find a trainer</a>
          </nav>
          <nav aria-label="Legal">
            <h3>Legal</h3>
            <a href="/legal/#privacy">Privacy</a>
            <a href="/legal/#terms">Terms</a>
          </nav>
        </div>
        <div className="lp-wrap lp-foot-base">
          <span>© {new Date().getFullYear()} APEX</span>
        </div>
      </footer>
    </div>
  );
}
