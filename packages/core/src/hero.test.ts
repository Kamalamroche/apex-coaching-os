import { describe, expect, it } from "vitest";
import { HERO_IMAGES, heroForExercise, heroForSport, heroForWorkout } from "./hero";

const ex = (name: string, pattern: string, category: string, extra: object = {}) => ({ name, pattern, category, ...extra }) as Parameters<typeof heroForExercise>[0];

describe("hero images", () => {
  it("matches each movement to a photo of that kind of lift", () => {
    expect(heroForExercise(ex("Back squat", "Squat", "Legs"))).toBe("squat");
    expect(heroForExercise(ex("Bulgarian split squat", "Squat", "Legs"))).toBe("lower");
    expect(heroForExercise(ex("Barbell hip thrust", "Hinge", "Legs"))).toBe("hip-thrust");
    expect(heroForExercise(ex("Romanian deadlift", "Hinge", "Legs"))).toBe("hinge");
    expect(heroForExercise(ex("Dumbbell bench press", "Push", "Chest"))).toBe("bench");
    expect(heroForExercise(ex("Dumbbell shoulder press", "Push", "Shoulders"))).toBe("upper");
    expect(heroForExercise(ex("Seated row", "Pull", "Back"))).toBe("pull");
    expect(heroForExercise(ex("Pull-Up", "Pull", "Back"))).toBe("calisthenics");
    expect(heroForExercise(ex("Ring L-sit", "Core", "Core"))).toBe("rings");
    expect(heroForExercise(ex("Sled Push", "Power", "Full body"))).toBe("sled");
    expect(heroForExercise(ex("Wall Ball", "Squat", "Full body"))).toBe("wall-ball");
    expect(heroForExercise(ex("Ski Erg", "Pull", "Full body"))).toBe("ski");
    expect(heroForExercise(ex("Kettlebell Swing", "Hinge", "Full body"))).toBe("kettlebell");
    expect(heroForExercise(ex("Plank", "Core", "Core"))).toBe("core");
    expect(heroForExercise(ex("Couch stretch", "Mobility", "Legs"))).toBe("mobility");
    expect(heroForExercise(ex("BOSU single-leg balance", "Core", "Legs"))).toBe("balance");
    expect(heroForExercise(ex("Farmer's Carry", "Carry", "Full body"))).toBe("dumbbell");
    expect(heroForExercise(ex("Downward dog", "Mobility", "Full body", { type: "Yoga" }))).toBe("yoga");
    expect(heroForExercise(ex("Banded hamstring stretch", "Core", "Legs", { type: "Stretching" }))).toBe("stretch");
    expect(heroForExercise(ex("Box Jump", "Squat", "Legs", { type: "Plyometric" }))).toBe("jump");
    expect(heroForExercise(ex("Power clean", "Hinge", "Full body"))).toBe("lift");
    expect(heroForExercise(ex("Sandbag lunge", "Squat", "Legs"))).toBe("sandbag");
    expect(heroForExercise(ex("Handstand kick-up", "Push", "Shoulders"))).toBe("skills");
    expect(heroForExercise(ex("Heavy bag rounds", "Push", "Full body"))).toBe("box");
  });
  it("uses the session type when the name says it", () => {
    expect(heroForWorkout({ name: "Race circuit A", items: [] })).toBe("sled");
    expect(heroForWorkout({ name: "Calisthenics · skills", items: [] })).toBe("calisthenics");
    expect(heroForWorkout({ name: "Mobility flow", items: [] })).toBe("mobility");
    expect(heroForWorkout({ name: "Circuit A · 40 on / 20 off", items: [] })).toBe("kettlebell");
    expect(heroForWorkout({ name: "HIIT finisher", items: [] })).toBe("rope");
    expect(heroForWorkout({ name: "Balance & stability", items: [] })).toBe("balance");
    expect(heroForWorkout({ name: "Sunrise yoga", items: [] })).toBe("yoga");
    expect(heroForWorkout({ name: "Reformer Pilates", items: [] })).toBe("pilates");
    expect(heroForWorkout({ name: "WOD · AMRAP 20", items: [] })).toBe("wod");
    expect(heroForWorkout({ name: "Olympic lifting", items: [] })).toBe("lift");
    expect(heroForWorkout({ name: "Plyo power", items: [] })).toBe("jump");
    expect(heroForWorkout({ name: "Handstand skills", items: [] })).toBe("skills");
    expect(heroForWorkout({ name: "Boxing conditioning", items: [] })).toBe("box");
    expect(heroForWorkout({ items: [] })).toBe("dumbbell");
  });
  it("picks a photo for each cardio sport and every image has a file", () => {
    expect(heroForSport("swim")).toBe("swim");
    expect(heroForSport("ride")).toBe("ride");
    expect(heroForSport("row")).toBe("ski");
    expect(heroForSport("hike")).toBe("hike");
    expect(heroForSport(undefined)).toBe("run");
    for (const h of Object.values(HERO_IMAGES)) {
      expect(h.src).toMatch(/^\/hero\/[a-z-]+\.webp$/);
      if (h.cut) expect(h.cut).toBe(h.src.replace(".webp", "-cut.webp"));
      expect(h.word.length).toBeLessThanOrEqual(6);
    }
  });
});
