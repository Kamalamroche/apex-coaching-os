import { hasDemo, sourceOf, youtubeEmbedUrl, youtubeThumb, type Exercise } from "@apex/core";
import { useState, type CSSProperties } from "react";
import { Icons } from "./icons";
import "./exerciseLibrary.css";

const SOURCE_LABEL = { apex: "APEX", custom: "Yours", youtube: "YouTube", upload: "Your video" } as const;

/** Where an exercise comes from, as a small tag. */
export function SourceTag({ exercise }: { exercise: Exercise }) {
  const s = sourceOf(exercise);
  if (exercise.teamFrom) return <span className="xl-src s-team"><Icons.clients width={11} height={11} aria-hidden />Gym · {exercise.teamFrom.split(" ")[0]}</span>;
  return <span className={`xl-src s-${s}`}>{s === "youtube" ? <Icons.linkVideo width={11} height={11} aria-hidden /> : null}{SOURCE_LABEL[s]}</span>;
}

/** A small picture for a library row or card: the demo clip's first frame, YouTube's thumbnail, or the initials. */
/** One colour per movement pattern, from the data palette, so a list of moves reads by type at a glance. */
const PATTERN_TINT: Record<string, string> = { Squat: "var(--viz-1)", Hinge: "var(--viz-2)", Push: "var(--viz-3)", Pull: "var(--viz-4)", Core: "var(--good)", Carry: "var(--warn)", Power: "var(--act)", Mobility: "var(--viz-3)", Isolation: "var(--viz-4)" };
export function patternTint(pattern: string | undefined): string { return (pattern && PATTERN_TINT[pattern]) || "var(--act)"; }

export function ExerciseThumb({ exercise: e, size = "sm" }: { exercise: Exercise; size?: "sm" | "lg" }) {
  const initials = e.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={`xl-thumb ${size}`} aria-hidden>
      {e.youtubeId ? <img src={youtubeThumb(e.youtubeId)} alt="" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        : <b>{initials}</b>}
      {!e.youtubeId && e.video && <ThumbFrame key={e.video.src} src={e.video.src} poster={e.video.poster} />}
      {hasDemo(e) && <i className="xl-play"><Icons.play width={size === "lg" ? 14 : 9} height={size === "lg" ? 14 : 9} /></i>}
    </span>
  );
}

/* The clip's own first frame, faded in over the initials once it has loaded. Never a stand-in photo of another
   athlete, so a row never shows one picture and then swaps to another. */
function ThumbFrame({ src, poster }: { src: string; poster?: string }) {
  const [on, setOn] = useState(false);
  return <video className={`demo-clip${on ? " on" : ""}`} src={`${src}#t=0.6`} poster={poster} muted playsInline preload="metadata" onLoadedData={() => setOn(true)} />;
}

/**
 * An exercise's own demo clip. A new exercise always gets a new player (no frame of the last clip left behind),
 * and the clip fades in once it is actually showing, over a plain background rather than an unrelated photo.
 */
export function DemoClip({ src, poster, label, className = "", style, controls }: { src: string; poster?: string | null; label: string; className?: string; style?: CSSProperties; controls?: boolean }) {
  return <ClipPlayer key={src} src={src} poster={poster ?? undefined} label={label} className={className} style={style} controls={controls} />;
}

function ClipPlayer({ src, poster, label, className, style, controls }: { src: string; poster?: string; label: string; className: string; style?: CSSProperties; controls?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <video className={`demo-clip${on ? " on" : ""} ${className}`.trim()} style={style} src={src} poster={poster} autoPlay muted loop playsInline controls={controls}
      preload="auto" aria-label={label} onLoadedData={() => setOn(true)} onPlaying={() => setOn(true)} />
  );
}

/** YouTube's own embedded player (privacy-enhanced). Never autoplays, never covered by our own controls. */
export function YoutubePlayer({ id, title, start }: { id: string; title: string; start?: number | null }) {
  return (
    <div className="xl-yt">
      <iframe src={youtubeEmbedUrl(id, start)} title={`${title} on YouTube`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
    </div>
  );
}
