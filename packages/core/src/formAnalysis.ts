/* Form analysis: turns the body points found in a client's form-check video (MediaPipe's 33-point model,
   one set per frame) into reps, joint angles, speed and a score per rep, plus a draft note for the coach.
   Pure and exercise-agnostic: the joint that moves most drives the rep count, the exercise name only
   picks which checks apply. Everything here is Data or an AI suggestion; the coach decides what to send. */

import { jointAngle, type BodyPoint } from "./repCounter";

export interface PoseFrame {
  /** Seconds from the start of the video. */
  t: number;
  /** 33 points, x and y from 0 to 1 across the picture; null when nobody was found. */
  points: BodyPoint[] | null;
}

export type Joint = "knee" | "hip" | "elbow";
export type FormFamily = "squat" | "hinge" | "press" | "pull" | "other";

export interface FrameMetrics {
  t: number;
  /** Degrees; null where the body wasn't found. */
  knee: number | null;
  hip: number | null;
  elbow: number | null;
  /** Upper body lean from upright, degrees (0 = upright, 90 = flat). */
  lean: number | null;
  /** The point that stands in for the bar (wrist, or shoulder for squats), picture units with x scaled to y. */
  bar: { x: number; y: number } | null;
  /** Bar point speed, m/s, positive going up (null at gaps or without a scale). */
  speed: number | null;
  /** Index of the rep this frame belongs to, if any. */
  rep: number | null;
}

export interface RepMetrics {
  index: number;
  /** Seconds: the rep runs start → end; bottom is the most bent moment, top the standing / locked-out one. */
  start: number;
  bottom: number;
  top: number;
  end: number;
  /** The lift itself (the concentric), seconds. */
  upStart: number;
  upEnd: number;
  /** Seconds. */
  duration: number;
  down: number;
  up: number;
  /** Joint angles at the bottom and at the top, degrees. */
  bottomAngles: Record<Joint, number | null>;
  topAngles: Record<Joint, number | null>;
  /** Most lean during the rep, degrees. */
  maxLean: number | null;
  /** How far the bar point travels up, cm (null without a height to scale by). */
  travelCm: number | null;
  /** Peak and average speed on the way up, m/s (null without a height). */
  peakSpeed: number | null;
  avgSpeed: number | null;
  /** Sideways drift of the bar point on the way up, cm. */
  driftCm: number | null;
  score: number;
  /** Short, plain-English faults, worst first. */
  faults: string[];
  good: boolean;
}

export interface FormAnalysis {
  exercise: string;
  family: FormFamily;
  side: "left" | "right";
  driver: Joint;
  frames: FrameMetrics[];
  reps: RepMetrics[];
  /** Frames where the body was found, out of all frames read. */
  tracked: number;
  total: number;
  averageScore: number | null;
  bestRep: number | null;
  /** Peak speed lost from the first rep to the last, percent (null with fewer than 2 reps or no height). */
  speedLossPct: number | null;
  /** Whether cm and m/s are scaled from the client's real height or an assumed 170 cm. */
  heightCm: number;
  heightAssumed: boolean;
}

const L = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, nose: 0 } as const;
const R = { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, nose: 0 } as const;
const JOINTS: Joint[] = ["knee", "hip", "elbow"];

export function formFamily(exercise: string): FormFamily {
  const e = exercise.toLowerCase();
  if (/deadlift|rdl|hinge|swing|good ?morning|hip thrust|clean|snatch|pull[- ]?through/.test(e)) return "hinge";
  if (/squat|lunge|split|step[- ]?up|leg press|pistol|thruster|wall ball/.test(e)) return "squat";
  if (/press|push|bench|dip|jerk|raise/.test(e)) return "press";
  if (/row|pull|chin|curl|lat/.test(e)) return "pull";
  return "other";
}

const vis = (p: BodyPoint | undefined) => (p ? p.visibility ?? 1 : 0);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : 0; };
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]! : 0; };
const round = (n: number | null, d = 0) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

/** Moving average over `w` frames, skipping gaps; gaps of up to 6 frames are filled in between known values. */
export function smooth(xs: (number | null)[], w = 5): (number | null)[] {
  const filled = [...xs];
  for (let i = 0; i < filled.length; i++) {
    if (filled[i] != null) continue;
    let a = i - 1; while (a >= 0 && filled[a] == null) a--;
    let b = i + 1; while (b < filled.length && xs[b] == null) b++;
    if (a >= 0 && b < filled.length && b - a <= 7) filled[i] = filled[a]! + ((xs[b]! - filled[a]!) * (i - a)) / (b - a);
  }
  const h = Math.floor(w / 2);
  return filled.map((_, i) => {
    const win = filled.slice(Math.max(0, i - h), i + h + 1).filter((v): v is number => v != null);
    return filled[i] == null || !win.length ? null : mean(win);
  });
}

/** Finds reps in a joint angle that closes (bends) and opens again. Returns [start, bottom, end] frame indexes. */
export function findReps(angle: (number | null)[]): [number, number, number][] {
  const known = angle.filter((v): v is number => v != null);
  if (known.length < 8) return [];
  const lo = pct(known, 0.05);
  const hi = pct(known, 0.95);
  if (hi - lo < 25) return [];
  // A line two thirds of the way up, so shallow reps still count (and get flagged) rather than vanish.
  const mid = lo + (hi - lo) * 0.65;
  const reps: [number, number, number][] = [];
  let i = 0;
  const n = angle.length;
  while (i < n) {
    // Next frame that drops below the midline.
    while (i < n && (angle[i] == null || angle[i]! >= mid)) i++;
    if (i >= n) break;
    let j = i;
    let bottom = i;
    while (j < n && (angle[j] == null || angle[j]! < mid)) { if (angle[j] != null && angle[j]! < angle[bottom]!) bottom = j; j++; }
    if (j >= n) break; // never came back up: not a finished rep
    // Start: the highest point since the last rep ended; end: the highest point before the next descent.
    const prevEnd = reps.length ? reps[reps.length - 1]![2] : 0;
    let start = i;
    for (let k = i; k >= prevEnd; k--) if (angle[k] != null && angle[k]! >= angle[start]! ) start = k;
    let end = j;
    let k = j;
    while (k < n && (angle[k] == null || angle[k]! >= mid)) { if (angle[k] != null && angle[k]! >= angle[end]!) end = k; k++; }
    if (angle[bottom]! <= mid - (hi - lo) * 0.15) reps.push([start, bottom, end]);
    i = j;
  }
  return reps;
}

export interface AnalyseOptions {
  /** Width / height of the video, so angles aren't squashed. */
  aspect: number;
  /** The client's height, to turn picture units into cm and m/s. */
  heightCm?: number | null;
}

export function analyseForm(exercise: string, frames: PoseFrame[], opts: AnalyseOptions): FormAnalysis {
  const family = formFamily(exercise);
  const sx = opts.aspect || 1;
  const tracked = frames.filter((f) => f.points && f.points.length >= 29).length;
  // The side facing the camera is the one the model sees best.
  const sideScore = (S: typeof L | typeof R) => mean(frames.flatMap((f) => (f.points ? [S.shoulder, S.elbow, S.wrist, S.hip, S.knee, S.ankle].map((k) => vis(f.points![k])) : [])));
  const side = sideScore(L) >= sideScore(R) ? "left" : "right";
  const S = side === "left" ? L : R;
  const pt = (f: PoseFrame, k: number): BodyPoint | null => {
    const p = f.points?.[k];
    return p && vis(p) >= 0.3 ? { x: p.x * sx, y: p.y } : null;
  };
  const ang = (f: PoseFrame, a: number, b: number, c: number) => {
    const A = pt(f, a), B = pt(f, b), C = pt(f, c);
    return A && B && C ? jointAngle(A, B, C) : null;
  };
  const raw = {
    knee: frames.map((f) => ang(f, S.hip, S.knee, S.ankle)),
    hip: frames.map((f) => ang(f, S.shoulder, S.hip, S.knee)),
    elbow: frames.map((f) => ang(f, S.shoulder, S.elbow, S.wrist)),
  };
  const sm: Record<Joint, (number | null)[]> = { knee: smooth(raw.knee), hip: smooth(raw.hip), elbow: smooth(raw.elbow) };
  const lean = smooth(frames.map((f) => {
    const sh = pt(f, S.shoulder), hp = pt(f, S.hip);
    return sh && hp ? (Math.atan2(Math.abs(sh.x - hp.x), Math.abs(hp.y - sh.y)) * 180) / Math.PI : null;
  }));
  const barKey = family === "squat" ? S.shoulder : S.wrist;
  const barX = smooth(frames.map((f) => pt(f, barKey)?.x ?? null));
  const barY = smooth(frames.map((f) => pt(f, barKey)?.y ?? null));

  // The joint that moves most counts the reps, with a nudge towards the one the exercise is built on.
  const prefer: Record<FormFamily, Joint> = { squat: "knee", hinge: "hip", press: "elbow", pull: "elbow", other: "knee" };
  const range = (j: Joint) => { const k = sm[j].filter((v): v is number => v != null); return k.length ? pct(k, 0.95) - pct(k, 0.05) : 0; };
  const driver = JOINTS.reduce((best, j) => (range(j) * (j === prefer[family] ? 1.25 : 1) > range(best) * (best === prefer[family] ? 1.25 : 1) ? j : best), prefer[family]);

  // Scale: standing body height in the picture (nose to ankle is about 0.9 of full height).
  const heightCm = opts.heightCm && opts.heightCm >= 120 && opts.heightCm <= 230 ? opts.heightCm : 170;
  const spans = frames.map((f) => { const n = pt(f, S.nose), a = pt(f, S.ankle); return n && a ? a.y - n.y : null; }).filter((v): v is number => v != null && v > 0.1);
  const bodyUnits = spans.length ? pct(spans, 0.9) / 0.9 : null;
  const cmPerUnit = bodyUnits ? heightCm / bodyUnits : null;

  const at = (xs: (number | null)[], i: number) => xs[i] ?? null;
  // Most lifts start at the top (squat, press): bend, then stand. Some start at the bottom (a deadlift from the floor):
  // when the video opens with the joint closed, reps are found as lifts up instead.
  const dv = sm[driver];
  const knownDv = dv.filter((v): v is number => v != null);
  const midDv = knownDv.length ? pct(knownDv, 0.05) + (pct(knownDv, 0.95) - pct(knownDv, 0.05)) * 0.5 : 0;
  const firstDv = dv.find((v): v is number => v != null);
  const liftFirst = firstDv != null && firstDv < midDv;
  const segs = liftFirst ? findReps(dv.map((v) => (v == null ? null : 360 - v))) : findReps(dv);
  const reps: RepMetrics[] = segs.map(([s, b, e], index) => {
    const t = (i: number) => frames[i]!.t;
    // low = the bent position, top = standing / locked out; the lift itself runs upFrom → upTo.
    const low = liftFirst ? s : b, top = liftFirst ? b : e;
    // The lift runs from the moment the joint leaves the bottom to the moment it reaches the top (not the pauses either side).
    const lowV = dv[low] ?? 0, topV = dv[top] ?? 0, span = Math.max(1, topV - lowV);
    let upFrom = low, upTo = top;
    for (let i = low; i <= top; i++) if (dv[i] != null && dv[i]! <= lowV + span * 0.1) upFrom = i;
    for (let i = top; i >= upFrom; i--) if (dv[i] != null && dv[i]! >= topV - span * 0.05) upTo = i;
    if (upTo <= upFrom) { upFrom = low; upTo = top; }
    // Speed of the bar point upwards during the lift.
    let peak = 0;
    for (let i = upFrom + 1; i <= upTo; i++) {
      const y0 = barY[i - 1], y1 = barY[i];
      const dt = t(i) - t(i - 1);
      if (y0 != null && y1 != null && dt > 0) peak = Math.max(peak, (y0 - y1) / dt);
    }
    const yb = at(barY, upFrom), ye = at(barY, upTo);
    const travel = yb != null && ye != null ? Math.abs(yb - ye) : null;
    const upXs = barX.slice(upFrom, upTo + 1).filter((v): v is number => v != null);
    const drift = upXs.length ? Math.max(...upXs) - Math.min(...upXs) : null;
    const up = t(upTo) - t(upFrom);
    const leans = lean.slice(s, e + 1).filter((v): v is number => v != null);
    const m = (u: number | null) => (u != null && cmPerUnit ? u * cmPerUnit : null);
    return {
      index, start: t(s), bottom: t(low), top: t(top), end: t(e), upStart: t(upFrom), upEnd: t(upTo),
      duration: round(t(e) - t(s), 2)!, down: round(liftFirst ? t(e) - t(b) : t(b) - t(s), 2)!, up: round(up, 2)!,
      bottomAngles: { knee: round(at(sm.knee, low)), hip: round(at(sm.hip, low)), elbow: round(at(sm.elbow, low)) },
      topAngles: { knee: round(at(sm.knee, top)), hip: round(at(sm.hip, top)), elbow: round(at(sm.elbow, top)) },
      maxLean: leans.length ? round(Math.max(...leans)) : null,
      travelCm: round(m(travel)),
      peakSpeed: cmPerUnit && peak > 0 ? round((peak * cmPerUnit) / 100, 2) : null,
      avgSpeed: cmPerUnit && travel != null && up > 0 ? round((travel * cmPerUnit) / 100 / up, 2) : null,
      driftCm: round(m(drift)),
      score: 100, faults: [], good: true,
    };
  });

  // Checks, then a score per rep.
  const bottomDriver = reps.map((r) => r.bottomAngles[driver]).filter((v): v is number => v != null);
  const typicalBottom = median(bottomDriver);
  const firstUp = reps[0]?.up ?? 0;
  for (const r of reps) {
    const f: [number, string][] = [];
    if (family === "squat" && r.bottomAngles.knee != null && r.bottomAngles.knee > 100) f.push([Math.min(25, Math.round((r.bottomAngles.knee - 100) * 0.8) + 10), "Not deep enough"]);
    if (family === "squat" && r.maxLean != null && r.maxLean > 50) f.push([15, "Chest dropped forward"]);
    if (family === "press" && r.bottomAngles.elbow != null && r.bottomAngles.elbow > 100) f.push([15, "Short range at the bottom"]);
    const top = r.topAngles[driver];
    if (top != null && top < 155) f.push([15, family === "hinge" ? "Hips not fully locked out" : "Not fully locked out"]);
    const bd = r.bottomAngles[driver];
    if (bd != null && reps.length >= 3 && Math.abs(bd - typicalBottom) > 15) f.push([10, "Depth changed from the other reps"]);
    if (firstUp > 0 && r.index > 0 && r.up > firstUp * 1.6) f.push([10, "Slowed down a lot on the way up"]);
    if (r.driftCm != null && r.driftCm > Math.max(8, heightCm * 0.06)) f.push([10, "Bar drifted forward or back"]);
    f.sort((a, b) => b[0] - a[0]);
    r.score = Math.max(0, 100 - f.reduce((t, [d]) => t + d, 0));
    r.faults = f.map(([, s]) => s);
    r.good = r.score >= 80;
  }
  const frameRep = (t: number) => reps.findIndex((r) => t >= r.start && t <= r.end);
  const metrics: FrameMetrics[] = frames.map((f, i) => {
    const bx = barX[i], by = barY[i];
    const rep = frameRep(f.t);
    const j = Math.max(0, i - 1), k = Math.min(frames.length - 1, i + 1);
    const y0 = barY[j], y1 = barY[k], dt = frames[k]!.t - frames[j]!.t;
    const speed = cmPerUnit && y0 != null && y1 != null && dt > 0 ? round(((y0 - y1) * cmPerUnit) / 100 / dt, 2) : null;
    return { t: f.t, knee: round(sm.knee[i] ?? null), hip: round(sm.hip[i] ?? null), elbow: round(sm.elbow[i] ?? null), lean: round(lean[i] ?? null), bar: bx != null && by != null ? { x: bx / sx, y: by } : null, speed, rep: rep >= 0 ? rep : null };
  });
  const speeds = reps.map((r) => r.peakSpeed).filter((v): v is number => v != null);
  const best = reps.length ? reps.reduce((b, r) => (r.score > b.score || (r.score === b.score && (r.peakSpeed ?? 0) > (b.peakSpeed ?? 0)) ? r : b)).index : null;
  return {
    exercise, family, side, driver, frames: metrics, reps, tracked, total: frames.length,
    averageScore: reps.length ? Math.round(mean(reps.map((r) => r.score))) : null,
    bestRep: best,
    speedLossPct: speeds.length >= 2 && speeds[0]! > 0 ? Math.round(((speeds[0]! - speeds[speeds.length - 1]!) / speeds[0]!) * 100) : null,
    heightCm, heightAssumed: !(opts.heightCm && opts.heightCm >= 120 && opts.heightCm <= 230),
  };
}

const JOINT_WORD: Record<Joint, string> = { knee: "knee", hip: "hip", elbow: "elbow" };

/** A short note the coach can edit before sending: what went well, the one fix, a cue. AI suggestion, never sent by itself. */
export function draftFormReply(a: FormAnalysis, clientFirstName = ""): string {
  if (!a.reps.length) return "";
  const hi = clientFirstName ? `${clientFirstName}, ` : "";
  const counts = new Map<string, number>();
  for (const r of a.reps) for (const f of r.faults) counts.set(f, (counts.get(f) ?? 0) + 1);
  const top = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
  const good: string[] = [];
  if (a.reps.every((r) => !r.faults.includes("Depth changed from the other reps"))) good.push("every rep hit the same depth");
  if (a.speedLossPct != null && a.speedLossPct <= 20) good.push(`your speed held well (only ${a.speedLossPct}% slower by the last rep)`);
  if (a.reps.every((r) => !r.faults.some((f) => f.includes("locked out")))) good.push("you finished every rep tall");
  if (a.bestRep != null) good.push(`rep ${a.bestRep + 1} was your best (${a.reps[a.bestRep]!.score}/100)`);
  const cue: Record<string, string> = {
    "Not deep enough": "Sit between your heels and aim to get your hip crease level with your knee.",
    "Chest dropped forward": "Big breath in at the top and keep your chest proud as you stand.",
    "Short range at the bottom": "Lower under control until your upper arm is level, then drive.",
    "Not fully locked out": "Finish each rep fully straight before starting the next.",
    "Hips not fully locked out": "Squeeze your glutes to stand all the way tall at the top.",
    "Depth changed from the other reps": "Pick one depth target and hit it every rep.",
    "Slowed down a lot on the way up": "Keep the load where the last rep moves as fast as the first, or rest a little longer.",
    "Bar drifted forward or back": "Keep the bar over your mid-foot the whole way up.",
  };
  const lines = [
    `${hi}nice work on this set. ${a.reps.length} rep${a.reps.length === 1 ? "" : "s"}, average score ${a.averageScore}/100.`,
    good.length ? `Good: ${good.slice(0, 2).join(", and ")}.` : "",
    top ? `One thing to fix: ${top[0].toLowerCase()} (${top[1]} of ${a.reps.length} reps). ${cue[top[0]] ?? ""}` : "No form faults stood out. Keep it exactly like this and we'll add load.",
    `Lowest ${JOINT_WORD[a.driver]} angle: about ${a.reps[0]!.bottomAngles[a.driver] ?? "?"}°.`,
  ];
  return lines.filter(Boolean).join("\n");
}
