import { exerciseFor } from "./workout";
import type { Sport } from "./activity";
import type { BodyArea, Exercise, Workout } from "./types";

/** Original HELIX campaign stills in apps/web/public/hero (made with Higgsfield, our own athletes; since 9 Dec 2026 on an open rooftop under sky, each in its own kit colour).
 * Each has a cut-out of the athlete (`cut`) so a big poster word can sit behind them. */
export type HeroImage =
  | "squat" | "lower" | "hip-thrust" | "hinge" | "bench" | "upper" | "pull" | "dumbbell"
  | "calisthenics" | "rings" | "sled" | "wall-ball" | "ski" | "kettlebell" | "core" | "mobility"
  | "rope" | "balance" | "run" | "swim" | "ride" | "recovery" | "coach" | "meal"
  | "yoga" | "stretch" | "pilates" | "wod" | "lift" | "jump" | "rope-pull" | "sandbag" | "skills" | "hike" | "box";

/** Colour of the poster word: "light" (white) or "act" (orange). */
export type HeroInk = "light" | "act";

export interface HeroArt { src: string; cut?: string; alt: string; focus: string; word: string; ink: HeroInk; video?: string }

/** Five-second moving versions of the stills (Higgsfield Kling image-to-video, first frame = last frame, so each loops as one
 * smooth rep), shipped with the app in /hero/loops. Covers fall back to the still for any image not listed here. */
export const HERO_LOOPS: Partial<Record<HeroImage | "team", true>> = {
  bench: true, calisthenics: true, coach: true, core: true, dumbbell: true, hinge: true, "hip-thrust": true, kettlebell: true,
  balance: true, lower: true, meal: true, mobility: true, pull: true, recovery: true, rope: true, ride: true, rings: true, run: true, ski: true,
  sled: true, squat: true, swim: true, team: true, upper: true, "wall-ball": true,
  yoga: true, stretch: true, pilates: true, wod: true, lift: true, jump: true, "rope-pull": true, sandbag: true, skills: true, hike: true, box: true,
};

const img = (file: string, alt: string, focus: string, word: string, ink: HeroInk, cut = true): HeroArt =>
  ({ src: `/hero/${file}.webp`, cut: cut ? `/hero/${file}-cut.webp` : undefined, alt, focus, word, ink, video: HERO_LOOPS[file as HeroImage] ? `/hero/loops/${file}.mp4` : undefined });

export const HERO_IMAGES: Record<HeroImage, HeroArt> = {
  squat: img("squat", "HELIX athlete seen from above in a deep barbell back squat on a sunlit sea-green court with a long shadow", "center 45%", "Squat", "light"),
  lower: img("lower", "HELIX athlete in a rust tee doing a walking lunge up sunlit white stone steps under a deep blue sky", "center 0%", "Legs", "light"),
  "hip-thrust": img("hip-thrust", "HELIX athlete in a lilac top doing a deficit sumo squat on APEX plates on green turf against a black wall", "center 50%", "Glutes", "light"),
  hinge: img("hinge", "HELIX athlete in a small APEX cap doing a single-leg dumbbell hinge from a bench in a boxing gym", "center 50%", "Hinge", "light"),
  bench: img("bench", "HELIX athlete bench pressing a barbell in a dark moody gym", "center 50%", "Press", "light"),
  upper: img("upper", "Two HELIX athletes in a reverse lunge pressing dumbbells overhead in a bright high-rise studio", "center 40%", "Upper", "light"),
  pull: img("pull", "HELIX athlete seen from behind doing a pull-up on a slim chrome bar in a walnut-panelled hallway", "center 40%", "Back", "light"),
  dumbbell: img("dumbbell", "HELIX athlete in a black cap doing a heavy farmer carry with hex dumbbells outside a garage gym", "center 40%", "Strong", "light"),
  calisthenics: img("calisthenics", "HELIX athlete doing a strict pull-up on a bar inside a terracotta arch against a deep blue sky", "center 45%", "Pull", "light"),
  rings: img("rings", "HELIX athlete in a sage set holding a dead hang from an outdoor steel rig", "center 0%", "Rings", "light"),
  sled: img("sled", "HELIX athlete in sky blue driving a push sled across a rooftop", "center 60%", "Race", "light"),
  "wall-ball": img("wall-ball", "HELIX athlete throwing a medicine ball high against a worn blue wall painted with APEX", "center 40%", "Power", "light"),
  ski: img("ski", "HELIX athlete in a red singlet rowing under arena spotlights in front of a crowd", "center 50%", "Engine", "light"),
  kettlebell: img("kettlebell", "HELIX athlete in silhouette swinging a kettlebell on a salt flat at dusk", "center 0%", "Swing", "light"),
  core: img("core", "HELIX athlete holding a forearm plank on a boardwalk over a misty lake at dawn", "center 50%", "Core", "light"),
  mobility: img("mobility", "HELIX athlete in a black cap and grey long sleeve in a deep side lunge stretch by a concrete wall", "center 50%", "Flow", "light"),
  rope: img("rope", "HELIX athlete in shield sunglasses and a burnt-orange vest skipping with a speed rope by a sunlit concrete wall", "center 25%", "Skip", "light"),
  balance: img("balance", "HELIX athlete in a white knotted tee balancing on one leg on a balance dome in a dance studio", "center 0%", "Poise", "light"),
  run: img("run", "HELIX athlete in silhouette running on a curved treadmill against a blue studio backdrop", "center 80%", "Run", "light"),
  swim: img("swim", "HELIX swimmer gliding on her back just above the floor of a deep blue pool", "center 50%", "Swim", "light", false),
  ride: img("ride", "HELIX cyclist in a deep red jersey seen from above on sunlit asphalt with a long shadow", "center 50%", "Ride", "light"),
  recovery: img("recovery", "HELIX athlete seen from above foam rolling his calf on green turf", "center 50%", "Rest", "light"),
  coach: img("coach", "Coach in an APEX cap guiding a client through a dumbbell movement in a dark gym", "center 40%", "Coach", "light"),
  yoga: img("yoga", "HELIX athlete seen from behind meditating cross-legged above a misty mountain valley at sunrise", "center 65%", "Yoga", "light"),
  stretch: img("stretch", "HELIX athlete in her fifties lying on a mat easing a hamstring stretch with a terracotta band", "center 45%", "Reach", "light"),
  pilates: img("pilates", "HELIX athlete on a Pilates reformer with her legs in the straps in a warm, moody studio", "center 100%", "Reform", "light"),
  wod: img("wod", "HELIX athlete driving her shoulder into a huge red padded block on arena turf", "center 45%", "WOD", "light"),
  lift: img("lift", "HELIX weightlifter in a green singlet holding a heavy clean in the front rack on a blue stage", "center 0%", "Lift", "light"),
  jump: img("jump", "HELIX athlete landing a box jump on a wooden box in a dark gym", "center 45%", "Jump", "light"),
  "rope-pull": img("rope-pull", "HELIX athlete in a black tee hauling a thick rope hand over hand in a race hall", "center 45%", "Haul", "light"),
  sandbag: img("sandbag", "HELIX athlete in a walking lunge with a sandbag across his shoulders on a black race track", "center 45%", "Grit", "light"),
  skills: img("skills", "HELIX athlete kicking up into a handstand beside a weathered concrete wall", "center 85%", "Skills", "light"),
  hike: img("hike", "HELIX hiker in a mustard jacket stepping across a mountain stream under a bright blue sky", "center 45%", "Hike", "light"),
  box: img("box", "HELIX boxer in a fluorescent top and white gloves throwing a straight punch above a city skyline", "center 30%", "Box", "light"),
  meal: img("meal", "HELIX athlete sprinkling seeds over six colourful protein bowls in a bright kitchen", "center 45%", "Fuel", "light"),
};

type HeroExercise = Pick<Exercise, "pattern" | "category" | "name"> & Partial<Pick<Exercise, "equipment" | "type">>;

/** Picks the photo that best matches one movement. It never shows a different kind of lift. */
export function heroForExercise(ex: HeroExercise): HeroImage {
  const name = ex.name.toLowerCase();
  if (/hip thrust|glute bridge/.test(name)) return "hip-thrust";
  if (/handstand|kick-up/.test(name)) return "skills";
  if (/boxing|shadow box|punch|jab|uppercut|heavy bag|pad work|kickbox/.test(name)) return "box";
  if (/rope pull|rope haul/.test(name)) return "rope-pull";
  if (/sandbag/.test(name)) return "sandbag";
  if (/tyre flip|tire flip/.test(name)) return "wod";
  if (/pilates|reformer/.test(name)) return "pilates";
  if (/\bclean\b|snatch|\bjerk\b/.test(name)) return "lift";
  if (/sled/.test(name)) return "sled";
  if (/wall ball|thruster/.test(name)) return "wall-ball";
  if (/ski erg|rowing machine|air bike/.test(name)) return "ski";
  if (/^run$|running/.test(name)) return "run";
  if (/jump rope|skipping|skip rope|double under/.test(name)) return "rope";
  if (/kettlebell swing|kb swing/.test(name)) return "kettlebell";
  if (ex.type === "Plyometric" || /box jump|broad jump|depth jump|tuck jump/.test(name)) return "jump";
  if (/balance|bosu|single-leg stand|stability/.test(name)) return "balance";
  if (/\bring|l-sit|muscle-up/.test(name)) return "rings";
  if (/pull-up|chin-up|pullup|\bdip/.test(name)) return "calisthenics";
  if (/split squat|lunge|step-up/.test(name)) return "lower";
  if (ex.pattern === "Squat" || /squat|leg press/.test(name)) return "squat";
  if (ex.pattern === "Push" && ex.category === "Shoulders") return "upper";
  if (ex.pattern === "Push" || ex.category === "Chest") return "bench";
  if (ex.pattern === "Hinge" || /deadlift|good morning/.test(name)) return "hinge";
  if (ex.pattern === "Pull" || /row|pulldown/.test(name)) return "pull";
  if (ex.type === "Yoga") return "yoga";
  if (ex.type === "Stretching") return "stretch";
  if (ex.pattern === "Mobility" || ex.type === "Mobility") return "mobility";
  if (ex.pattern === "Core" || ex.category === "Core") return "core";
  if (ex.category === "Shoulders" || ex.category === "Arms") return "upper";
  if (ex.category === "Legs") return "lower";
  return "dumbbell";
}

/** Session types a coach names a day after. Checked before the first lift, because "Race circuit" says more than its first run. */
const BY_NAME: [RegExp, HeroImage][] = [
  [/sandbag/, "sandbag"],
  [/boxing|kickbox|pad work|\bfight|combat/, "box"],
  [/rope pull|rope haul/, "rope-pull"],
  [/hyrox|race|station|hybrid/, "sled"],
  [/calisthenic|bodyweight|gymnastic|street workout/, "calisthenics"],
  [/handstand|\bskills?\b/, "skills"],
  [/balance|stability|prehab/, "balance"],
  [/yoga/, "yoga"],
  [/pilates|reformer/, "pilates"],
  [/stretch|flexib/, "stretch"],
  [/mobility|recovery/, "mobility"],
  [/hiit|cardio|skipping|jump rope/, "rope"],
  [/plyo|jump|explosive/, "jump"],
  [/olympic|weightlifting|\bclean\b|snatch/, "lift"],
  [/\bwod\b|amrap|emom|crossfit|metcon/, "wod"],
  [/hike|hiking|\bwalk/, "hike"],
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
    case "walk": case "hike": return "hike";
    default: return "run";
  }
}

/** Action pictures for browsing the library by body area (board campaign set, 13 Dec 2026), in apps/web/public/train. */
export const AREA_ART: Record<BodyArea, { src: string; alt: string }> = {
  Legs: { src: "/train/legs.webp", alt: "Athlete in black mid-air in a jump squat under a light-grid ceiling" },
  Chest: { src: "/train/chest.webp", alt: "Athlete in sage green holding a push-up under cross-shaped lights" },
  Back: { src: "/train/back.webp", alt: "Two athletes in silhouette doing renegade rows at dusk" },
  Shoulders: { src: "/train/shoulders.webp", alt: "Athlete in white pressing dumbbells overhead under a light rig" },
  Arms: { src: "/train/arms.webp", alt: "Athlete in white curling dumbbells under a light-grid ceiling" },
  Core: { src: "/train/core.webp", alt: "Athlete in white holding a V-sit under a light rig" },
  "Full body": { src: "/train/full-body.webp", alt: "Athlete in black driving a push sled" },
};
