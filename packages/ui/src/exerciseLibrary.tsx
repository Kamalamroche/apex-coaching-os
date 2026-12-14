import { HERO_IMAGES, hasDemo, heroForExercise, sourceOf, youtubeEmbedUrl, youtubeThumb, type Exercise } from "@apex/core";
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
export function ExerciseThumb({ exercise: e, size = "sm" }: { exercise: Exercise; size?: "sm" | "lg" }) {
  const initials = e.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={`xl-thumb ${size}`} aria-hidden>
      {e.youtubeId ? <img src={youtubeThumb(e.youtubeId)} alt="" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        : e.video ? <video src={`${e.video.src}#t=0.6`} poster={e.video.poster ?? HERO_IMAGES[heroForExercise(e)].src} muted playsInline preload="metadata" />
        : <b>{initials}</b>}
      {hasDemo(e) && <i className="xl-play"><Icons.play width={size === "lg" ? 14 : 9} height={size === "lg" ? 14 : 9} /></i>}
    </span>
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
