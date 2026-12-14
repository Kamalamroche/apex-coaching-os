import { describe, expect, it } from "vitest";
import { analyseForm, draftFormReply, findReps, formFamily, formReport, formReportText, ghostAt, matchRepTime, repChecks, smooth, type PoseFrame } from "./formAnalysis";
import type { BodyPoint } from "./repCounter";

/** A side-on squatter drawn with straight segments. depth 0 = standing, 1 = full squat. Left side faces the camera. */
function squatPose(depth: number, leanDeg = 20): BodyPoint[] {
  const pts: BodyPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const shin = 0.22, thigh = 0.22, torso = 0.28;
  const ankle = { x: 0.5, y: 0.92 };
  const kneeA = (90 - 60 * depth) * (Math.PI / 180); // shin angle from horizontal
  const knee = { x: ankle.x + Math.cos(kneeA) * shin * 0.4, y: ankle.y - Math.sin(kneeA) * shin };
  const hipBack = depth * 0.2;
  const hip = { x: knee.x - hipBack, y: knee.y - Math.sqrt(Math.max(0.0001, thigh * thigh - hipBack * hipBack)) };
  const l = ((leanDeg * depth + 3) * Math.PI) / 180;
  const shoulder = { x: hip.x + Math.sin(l) * torso, y: hip.y - Math.cos(l) * torso };
  const set = (i: number, p: { x: number; y: number }) => { pts[i] = { ...p, visibility: 0.95 }; };
  set(27, ankle); set(25, knee); set(23, hip); set(11, shoulder);
  set(13, { x: shoulder.x + 0.05, y: shoulder.y + 0.1 }); set(15, { x: shoulder.x + 0.1, y: shoulder.y + 0.05 });
  set(0, { x: shoulder.x + 0.02, y: shoulder.y - 0.1 });
  return pts;
}

function squatVideo(reps: { depth: number; lean?: number; upFrames?: number }[], fps = 15): PoseFrame[] {
  const frames: PoseFrame[] = [];
  let t = 0;
  const push = (d: number, lean = 20) => { frames.push({ t: Math.round(t * 1000) / 1000, points: squatPose(d, lean) }); t += 1 / fps; };
  for (let i = 0; i < 8; i++) push(0);
  for (const r of reps) {
    for (let i = 1; i <= 12; i++) push((r.depth * i) / 12, r.lean);
    for (let i = (r.upFrames ?? 12) - 1; i >= 0; i--) push((r.depth * i) / (r.upFrames ?? 12), r.lean);
    for (let i = 0; i < 6; i++) push(0);
  }
  return frames;
}

describe("form analysis", () => {
  it("knows the family of an exercise", () => {
    expect(formFamily("Barbell Back Squat")).toBe("squat");
    expect(formFamily("Trap Bar Deadlift")).toBe("hinge");
    expect(formFamily("Push Press")).toBe("press");
    expect(formFamily("Seated Cable Row")).toBe("pull");
  });

  it("smooths and fills short gaps", () => {
    expect(smooth([10, null, 30], 1)).toEqual([10, 20, 30]);
  });

  it("finds each rep in a bending joint", () => {
    const wave = Array.from({ length: 90 }, (_, i) => 170 - 80 * Math.max(0, Math.sin((i / 30) * Math.PI * 2)));
    expect(findReps(wave)).toHaveLength(3);
  });

  it("counts squats, measures depth and scores a shallow, leaning rep lower", () => {
    const a = analyseForm("Barbell Back Squat", squatVideo([{ depth: 1 }, { depth: 1 }, { depth: 0.65, lean: 75 }]), { aspect: 1, heightCm: 180 });
    expect(a.family).toBe("squat");
    expect(a.side).toBe("left");
    expect(a.driver).toBe("knee");
    expect(a.reps).toHaveLength(3);
    expect(a.reps[0]!.bottomAngles.knee!).toBeLessThan(100);
    expect(a.reps[0]!.good).toBe(true);
    expect(a.reps[2]!.faults).toContain("Not deep enough");
    expect(a.reps[2]!.score).toBeLessThan(a.reps[0]!.score);
    expect(repChecks(a, a.reps[2]!).find((c) => c.label === "Depth")!.ok).toBe(false);
    expect(repChecks(a, a.reps[0]!).map((c) => c.ok)).toEqual([true, true, true, null, true]);
    expect(a.bestRep).toBe(0);
    expect(a.reps[0]!.travelCm!).toBeGreaterThan(5);
    expect(a.reps[0]!.peakSpeed!).toBeGreaterThan(0);
    expect(a.heightAssumed).toBe(false);
    expect(a.frames.some((f) => f.rep === 1)).toBe(true);
  });

  it("reports speed lost and drafts a reply the coach can edit", () => {
    const a = analyseForm("Back Squat", squatVideo([{ depth: 1, upFrames: 8 }, { depth: 1, upFrames: 10 }, { depth: 1, upFrames: 16 }]), { aspect: 1 });
    expect(a.heightAssumed).toBe(true);
    expect(a.speedLossPct!).toBeGreaterThan(20);
    expect(a.reps[2]!.faults).toContain("Slowed down a lot on the way up");
    const note = draftFormReply(a, "Priya");
    expect(note).toMatch(/^Priya, nice work on this set\. 3 reps/);
    expect(note).toContain("One thing to fix: slowed down a lot on the way up");
  });

  it("lays the best rep over a weaker one and points at the biggest gap", () => {
    const poses = squatVideo([{ depth: 1 }, { depth: 1 }, { depth: 0.65, lean: 75 }]);
    const a = analyseForm("Back Squat", poses, { aspect: 1, heightCm: 180 });
    const r2 = a.reps[2]!, r0 = a.reps[0]!;
    expect(matchRepTime(r2, r0, r2.start)).toBeCloseTo(r0.start, 5);
    expect(matchRepTime(r2, r0, r2.bottom)).toBeCloseTo(r0.bottom, 5);
    expect(matchRepTime(r2, r0, r2.end)).toBeCloseTo(r0.end, 5);
    const g = ghostAt(a, poses, r2.bottom)!;
    expect(g.rep).toBe(0);
    expect(g.points[27]!.x).toBeCloseTo(poses[0]!.points![27]!.x, 5); // lined up on the feet
    expect(g.gap).not.toBeNull();
    expect(g.gap!.cm!).toBeGreaterThan(5);
    expect(["Hands", "Elbow"]).not.toContain(g.gap!.name); // hands only hold the bar in a squat
    // Nothing to compare on the best rep itself, or between reps.
    expect(ghostAt(a, poses, r0.bottom)).toBeNull();
    expect(ghostAt(a, poses, 0)).toBeNull();
  });

  it("writes a one-page report: two strong points, one fix, three drills", () => {
    const a = analyseForm("Back Squat", squatVideo([{ depth: 1 }, { depth: 1 }, { depth: 0.65, lean: 75 }]), { aspect: 1, heightCm: 180 });
    const r = formReport(a, "Priya Sharma");
    expect(r.strengths).toHaveLength(2);
    expect(r.fix?.title).toBe("Not deep enough");
    expect(r.drills).toHaveLength(3);
    expect(r.drills[0]!.name).toMatch(/Box squat/);
    expect(r.numbers.length).toBeGreaterThan(1);
    const text = formReportText(r);
    expect(text).toMatch(/^Back Squat: 3 reps, \d+\/100/);
    expect(text).toContain("One thing to fix: Not deep enough");
    expect(text).toContain("1. Box squat");
  });

  it("returns no reps when nobody is in the frame", () => {
    const a = analyseForm("Squat", Array.from({ length: 30 }, (_, i) => ({ t: i / 15, points: null })), { aspect: 1 });
    expect(a.reps).toEqual([]);
    expect(a.averageScore).toBeNull();
    expect(draftFormReply(a)).toBe("");
  });
});

describe("form analysis on a real video", () => {
  it("finds the one trap bar deadlift in the HELIX demo clip, lifted from the floor", async () => {
    const fx = (await import("./fixtures/trapBarDeadliftPose")).TRAP_BAR_DEADLIFT_POSE;
    const frames: PoseFrame[] = fx.frames.map(([t, pts]) => ({ t, points: pts ? pts.map((q) => (q ? { x: q[0]!, y: q[1]!, visibility: q[2]! } : { x: 0, y: 0, visibility: 0 })) : null }));
    const a = analyseForm("Trap Bar Deadlift", frames, { aspect: fx.aspect, heightCm: 180 });
    expect(a.family).toBe("hinge");
    expect(a.driver).toBe("hip");
    expect(a.reps).toHaveLength(1);
    const r = a.reps[0]!;
    expect(r.bottom).toBeLessThan(r.top);
    expect(r.topAngles.hip!).toBeGreaterThan(165);
    expect(r.bottomAngles.hip!).toBeLessThan(90);
    expect(r.up).toBeGreaterThan(0.8);
    expect(r.up).toBeLessThan(2.5);
    expect(r.peakSpeed!).toBeGreaterThan(0.2);
    const rep = formReport(a);
    expect(rep.fix).toBeNull();
    expect(rep.drills[0]!.name).toBe("Romanian deadlift");
    expect(ghostAt(a, frames, r.bottom)).toBeNull();
  });
});
