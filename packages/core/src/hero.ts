import { exerciseFor } from "./workout";
import type { Sport } from "./activity";
import type { BodyArea, Exercise, Workout } from "./types";

/** Original HELIX campaign stills in apps/web/public/hero (made with Higgsfield, our own athletes; since 9 Dec 2026 on an open rooftop under sky, each in its own kit colour).
 * Each has a cut-out of the athlete (`cut`) so a big poster word can sit behind them. */
export type HeroImage =
  | "squat" | "lower" | "hip-thrust" | "hinge" | "bench" | "upper" | "pull" | "dumbbell"
  | "calisthenics" | "rings" | "sled" | "wall-ball" | "ski" | "kettlebell" | "core" | "mobility"
  | "rope" | "run" | "swim" | "ride" | "recovery" | "coach" | "meal";

/** Colour of the poster word: "light" (white) or "act" (orange). */
export type HeroInk = "light" | "act";

export interface HeroArt { src: string; cut?: string; alt: string; focus: string; word: string; ink: HeroInk; video?: string }

/** Five-second moving versions of the stills (Higgsfield Kling image-to-video, first frame = last frame, so each loops as one
 * smooth rep), shipped with the app in /hero/loops. Covers fall back to the still for any image not listed here. */
export const HERO_LOOPS: Partial<Record<HeroImage | "team", true>> = {
  bench: true, calisthenics: true, coach: true, core: true, dumbbell: true, hinge: true, "hip-thrust": true, kettlebell: true,
  lower: true, meal: true, mobility: true, pull: true, recovery: true, rope: true, ride: true, rings: true, run: true, ski: true,
  sled: true, squat: true, swim: true, team: true, upper: true, "wall-ball": true,
};

const img = (file: string, alt: string, focus: string, word: string, ink: HeroInk, cut = true): HeroArt =>
  ({ src: `/hero/${file}.webp`, cut: cut ? `/hero/${file}-cut.webp` : undefined, alt, focus, word, ink, video: HERO_LOOPS[file as HeroImage] ? `/hero/loops/${file}.mp4` : undefined });

export const HERO_IMAGES: Record<HeroImage, HeroArt> = {
  squat: img("squat", "HELIX athlete seen from above in a deep barbell back squat on a sunlit sea-green court with a long shadow", "center 45%", "Squat", "light"),
  lower: img("lower", "HELIX athlete in a rust tee doing a walking lunge up sunlit white stone steps under a deep blue sky", "center 0%", "Legs", "light"),
  "hip-thrust": img("hip-thrust", "HELIX athlete in lilac at the top of a barbell hip thrust on a rooftop under open sky", "center 55%", "Glutes", "light"),
  hinge: img("hinge", "HELIX athlete in sky blue setting up a barbell deadlift on a rooftop under open sky", "center 55%", "Hinge", "light"),
  bench: img("bench", "HELIX athlete in a coral tee pressing dumbbells on a bench on a rooftop", "center 55%", "Press", "light"),
  upper: img("upper", "HELIX athlete in sage green pressing dumbbells overhead under open sky", "center 30%", "Upper", "light"),
  pull: img("pull", "HELIX athlete in sky blue doing a one-arm dumbbell row on a rooftop", "center 55%", "Back", "light"),
  dumbbell: img("dumbbell", "HELIX athlete in a terracotta tee holding heavy dumbbells on a rooftop", "center 45%", "Strong", "light"),
  calisthenics: img("calisthenics", "HELIX athlete doing a strict pull-up on a bar inside a terracotta arch against a deep blue sky", "center 45%", "Pull", "light"),
  rings: img("rings", "HELIX athlete in cobalt blue holding an L-sit on rings under open sky", "center 50%", "Rings", "light"),
  sled: img("sled", "HELIX athlete in sky blue driving a push sled across a rooftop", "center 60%", "Race", "light"),
  "wall-ball": img("wall-ball", "HELIX athlete in lilac throwing a medicine ball under open sky", "center 35%", "Power", "light"),
  ski: img("ski", "HELIX athlete in sage green on a rowing machine on a rooftop", "center 60%", "Engine", "light"),
  kettlebell: img("kettlebell", "HELIX athlete in silhouette swinging a kettlebell on a salt flat at dusk", "center 0%", "Swing", "light"),
  core: img("core", "HELIX athlete holding a forearm plank on a boardwalk over a misty lake at dawn", "center 50%", "Core", "light"),
  mobility: img("mobility", "HELIX athlete in a black cap and grey long sleeve in a deep side lunge stretch by a concrete wall", "center 50%", "Flow", "light"),
  rope: img("rope", "HELIX athlete in shield sunglasses and a burnt-orange vest skipping with a speed rope by a sunlit concrete wall", "center 25%", "Skip", "light"),
  run: img("run", "HELIX athlete in silhouette running on a curved treadmill against a blue studio backdrop", "center 80%", "Run", "light"),
  swim: img("swim", "HELIX swimmer gliding on her back just above the floor of a deep blue pool", "center 50%", "Swim", "light", false),
  ride: img("ride", "HELIX cyclist in a deep red jersey seen from above on sunlit asphalt with a long shadow", "center 50%", "Ride", "light"),
  recovery: img("recovery", "HELIX athlete foam rolling on a rooftop in soft morning light", "center 65%", "Rest", "light"),
  coach: img("coach", "Coach talking a HELIX athlete through her plan on a rooftop under open sky", "center 45%", "Coach", "light"),
  meal: img("meal", "A chicken, quinoa and avocado bowl on a sunlit stone table", "center 65%", "Fuel", "light", false),
};

type HeroExercise = Pick<Exercise, "pattern" | "category" | "name"> & Partial<Pick<Exercise, "equipment" | "type">>;

/** Picks the photo that best matches one movement. It never shows a different kind of lift. */
export function heroForExercise(ex: HeroExercise): HeroImage {
  const name = ex.name.toLowerCase();
  if (/hip thrust|glute bridge/.test(name)) return "hip-thrust";
  if (/sled/.test(name)) return "sled";
  if (/wall ball|thruster/.test(name)) return "wall-ball";
  if (/ski erg|rowing machine|air bike/.test(name)) return "ski";
  if (/^run$|running/.test(name)) return "run";
  if (/jump rope|skipping|skip rope|double under/.test(name)) return "rope";
  if (/kettlebell swing|kb swing/.test(name)) return "kettlebell";
  if (/\bring|l-sit|muscle-up/.test(name)) return "rings";
  if (/pull-up|chin-up|pullup|\bdip/.test(name)) return "calisthenics";
  if (/split squat|lunge|step-up/.test(name)) return "lower";
  if (ex.pattern === "Squat" || /squat|leg press/.test(name)) return "squat";
  if (ex.pattern === "Push" && ex.category === "Shoulders") return "upper";
  if (ex.pattern === "Push" || ex.category === "Chest") return "bench";
  if (ex.pattern === "Hinge" || /deadlift|good morning/.test(name)) return "hinge";
  if (ex.pattern === "Pull" || /row|pulldown/.test(name)) return "pull";
  if (ex.pattern === "Mobility" || ex.type === "Mobility" || ex.type === "Stretching" || ex.type === "Yoga") return "mobility";
  if (ex.pattern === "Core" || ex.category === "Core") return "core";
  if (ex.category === "Shoulders" || ex.category === "Arms") return "upper";
  if (ex.category === "Legs") return "lower";
  return "dumbbell";
}

/** Session types a coach names a day after. Checked before the first lift, because "Race circuit" says more than its first run. */
const BY_NAME: [RegExp, HeroImage][] = [
  [/hyrox|race|station|hybrid/, "sled"],
  [/calisthenic|bodyweight|gymnastic|street workout/, "calisthenics"],
  [/mobility|yoga|stretch|flexib|recovery/, "mobility"],
  [/hiit|cardio|skipping|jump rope/, "rope"],
  [/circuit|conditioning|metcon|interval|engine/, "kettlebell"],
  [/\bcore\b|\babs\b/, "core"],
  [/\brun\b|running|tempo|5 ?k|10 ?k/, "run"],
];

/** Picks the photo for a session: its type when the name says it, otherwise its first main lift. */
export function heroForWorkout(w: Pick<Workout, "items"> & { name?: string }): HeroImage {
  const name = (w.name ?? "").toLowerCase();
  const named = BY_NAME.find(([re]) => re.test(name));
  if (named) return named[1];
  const exercises = w.items.map(exerciseFor);
  if (exercises.length >= 3 && exercises.every((e) => e.equipment === "Bodyweight")) return "calisthenics";
  const first = exercises[0];
  if (!first) return "dumbbell";
  const hero = heroForExercise(first);
  if (hero !== "dumbbell") return hero;
  if (/upper|push|pull|chest|back|arms|shoulder/.test(name)) return "upper";
  if (/lower|legs?\b|glute/.test(name)) return "lower";
  return hero;
}

/** Picks the photo for a cardio sport. */
export function heroForSport(sport: Sport | undefined): HeroImage {
  switch (sport) {
    case "swim": return "swim";
    case "ride": return "ride";
    case "row": return "ski";
    default: return "run";
  }
}

/** Action pictures for browsing the library by body area (rooftop set, 9 Dec 2026), in apps/web/public/train. */
export const AREA_ART: Record<BodyArea, { src: string; alt: string }> = {
  Legs: { src: "/train/legs.webp", alt: "Athlete in sky blue mid-air in a jump squat" },
  Chest: { src: "/train/chest.webp", alt: "Athlete in coral doing a clap push-up" },
  Back: { src: "/train/back.webp", alt: "Athlete in sage green at the top of a pull-up" },
  Shoulders: { src: "/train/shoulders.webp", alt: "Athlete in yellow pressing dumbbells overhead" },
  Arms: { src: "/train/arms.webp", alt: "Athlete in lilac curling a dumbbell" },
  Core: { src: "/train/core.webp", alt: "Athlete in coral holding a hanging leg raise" },
  "Full body": { src: "/train/full-body.webp", alt: "Athlete in terracotta jumping out of a burpee" },
};
