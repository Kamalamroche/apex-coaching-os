/* Recording a run, ride, walk or hike with the phone's GPS. The phone hands over a fix every second or so; this keeps
 * the good ones, adds up distance and moving time, notices stops (auto-pause), marks each km or mile, and turns the
 * finished track into a normal activity with its map, splits and charts. Pure, so every number is tested. */

import { activityFromTrack, haversine, type Activity, type Sport, type TrackPoint } from "./activity";
import { metresPer, speedFrom, speedUnit, type DistanceUnit } from "./units";
import { spokenTime, wordsToDigits } from "./voiceCoach";

/** The sports a phone can record outdoors. */
export const RECORD_SPORTS: Sport[] = ["run", "ride", "walk", "hike"];

/** One reading from the phone. */
export interface GpsFix {
  /** Unix ms. */
  t: number;
  lat: number;
  lon: number;
  /** How sure the phone is, in metres (smaller is better). */
  acc?: number;
  ele?: number | null;
}

/** Fixes worse than this are ignored: indoors or under trees, the dot wanders. */
export const MAX_ACCURACY_M = 35;
/** Faster than this (m/s) between two fixes is a GPS jump, not the athlete. */
const MAX_SPEED: Record<Sport, number> = { run: 11, walk: 4, hike: 4, ride: 25, row: 8, swim: 3, other: 25 };
/** Slower than this (m/s) counts as stopped. */
const MOVING: Record<Sport, number> = { run: 1, walk: 0.5, hike: 0.3, ride: 1.5, row: 0.8, swim: 0.2, other: 0.3 };
/** Stopped for this long and the clock pauses itself. */
export const AUTO_PAUSE_S = 8;

export interface Recording {
  sport: Sport;
  unit: DistanceUnit;
  startedAt: number;
  /** Every fix kept, with `dist` set to the distance so far, so paused gaps never add distance. */
  points: TrackPoint[];
  metres: number;
  movingMs: number;
  /** The client pressed pause. */
  paused: boolean;
  /** Stood still for a while: the clock stops until they move again. */
  autoPaused: boolean;
  /** The last fix kept, and the next one starts a fresh line (after a pause). */
  last: GpsFix | null;
  fresh: boolean;
  /** When the athlete last moved. */
  movedAt: number;
  /** Moving seconds at each whole km (or mile). */
  marks: number[];
  /** Accuracy of the last fix seen, kept or not, for the GPS signal pill. */
  accuracy: number | null;
}

export function startRecording(sport: Sport, unit: DistanceUnit, now: number): Recording {
  return { sport, unit, startedAt: now, points: [], metres: 0, movingMs: 0, paused: false, autoPaused: false, last: null, fresh: true, movedAt: now, marks: [], accuracy: null };
}

/** Takes in one fix. Poor, jumpy or paused fixes are left out. */
export function addFix(r: Recording, f: GpsFix): Recording {
  const accuracy = f.acc ?? null;
  if (!Number.isFinite(f.lat) || !Number.isFinite(f.lon) || Math.abs(f.lat) > 90 || Math.abs(f.lon) > 180) return r;
  if (accuracy !== null && accuracy > MAX_ACCURACY_M) return { ...r, accuracy };
  if (r.paused) return { ...r, accuracy, last: f, fresh: true };
  const point = (dist: number): TrackPoint => ({ t: f.t, lat: f.lat, lon: f.lon, dist, ...(f.ele !== undefined && f.ele !== null && Number.isFinite(f.ele) ? { ele: f.ele } : {}) });
  if (!r.last || r.fresh) {
    return { ...r, accuracy, last: f, fresh: false, movedAt: f.t, points: [...r.points, point(r.metres)] };
  }
  const dt = (f.t - r.last.t) / 1000;
  if (dt <= 0) return { ...r, accuracy };
  const d = haversine([r.last.lat, r.last.lon], [f.lat, f.lon]);
  if (d / dt > MAX_SPEED[r.sport]) return { ...r, accuracy };
  // Standing still, the dot drifts a few metres: only count a move bigger than the noise.
  const noise = Math.max(3, Math.min(12, (accuracy ?? 8) * 0.5));
  const moving = d >= noise && d / dt >= MOVING[r.sport];
  if (!moving) {
    const autoPaused = (f.t - r.movedAt) / 1000 >= AUTO_PAUSE_S;
    // Keep measuring from the last fix until the move beats the noise, but not for ever: after a stop (or a slow
    // drift) start measuring afresh from here, without adding the drift, so setting off again counts at once.
    const reanchor = d >= noise || dt > 10;
    return { ...r, accuracy, autoPaused, ...(reanchor ? { last: f } : {}) };
  }
  const metres = r.metres + d;
  const movingMs = r.movingMs + Math.min(dt, 30) * 1000;
  const per = splitEvery(r.sport, r.unit);
  const marks = [...r.marks];
  while ((marks.length + 1) * per <= metres) {
    // Moving time at the mark, worked out along the last stretch.
    const into = ((marks.length + 1) * per - r.metres) / d;
    marks.push(Math.round((r.movingMs + into * Math.min(dt, 30) * 1000) / 1000));
  }
  return { ...r, accuracy, last: f, metres, movingMs, marks, movedAt: f.t, autoPaused: false, points: [...r.points, point(metres)] };
}

export const pauseRecording = (r: Recording): Recording => ({ ...r, paused: true, autoPaused: false });
export const resumeRecording = (r: Recording, now: number): Recording => ({ ...r, paused: false, fresh: true, movedAt: now });

/** Where a split is marked: every km or mile on foot, every 5 on a bike. */
export const splitEvery = (sport: Sport, unit: DistanceUnit): number => metresPer(unit) * (sport === "ride" ? 5 : 1);

/** Moving seconds so far. */
export const movingSeconds = (r: Recording): number => Math.round(r.movingMs / 1000);

/** Pace (or speed on a bike) over the last stretch, as shown: "5:12 /km", "24.3 km/h", or "–" when standing. */
export function currentPace(r: Recording, windowS = 20): string {
  const pts = r.points;
  if (pts.length < 2 || r.autoPaused || r.paused) return "–";
  const end = pts.at(-1)!;
  let i = pts.length - 2;
  while (i > 0 && (end.t! - pts[i]!.t!) / 1000 < windowS) i--;
  const start = pts[i]!;
  const m = end.dist! - start.dist!;
  const s = (end.t! - start.t!) / 1000;
  if (m < 5 || s <= 0) return "–";
  return paceText(m, s, r.sport, r.unit);
}

/** Average pace (or speed) over the whole recording. */
export const averagePace = (r: Recording): string => (r.metres < 20 || r.movingMs < 5000 ? "–" : paceText(r.metres, r.movingMs / 1000, r.sport, r.unit));

function paceText(m: number, s: number, sport: Sport, unit: DistanceUnit): string {
  if (sport === "ride") return `${speedFrom(m / s, unit).toFixed(1)} ${speedUnit(unit)}`;
  const per = (s / m) * metresPer(unit);
  if (per > 60 * 60) return "–";
  return `${Math.floor(per / 60)}:${String(Math.round(per % 60) % 60).padStart(2, "0")} /${unit}`;
}

/** The finished recording as an activity. Too short (under 50 m or 30 s) gives null: nothing worth saving. */
export function finishRecording(r: Recording, id: string, name?: string): Activity | null {
  if (r.points.length < 2 || r.metres < 50 || r.movingMs < 30000) return null;
  const a = activityFromTrack(r.points, { id, sport: r.sport, source: "file", name, totals: { movingSeconds: movingSeconds(r), metres: Math.round(r.metres) } });
  return { ...a, detail: { ...a.detail, recordedOn: "phone" } };
}

/* ---------- What the coach voice says ---------- */

const unitWord = (unit: DistanceUnit, n: number) => (unit === "mi" ? (n === 1 ? "mile" : "miles") : n === 1 ? "kilometre" : "kilometres");

/** Said at each km (or mile): "2 kilometres. 10 minutes 24. Last kilometre 5 minutes 8." */
export function splitLine(r: Recording): string | null {
  const n = r.marks.length;
  if (!n) return null;
  const per = splitEvery(r.sport, r.unit) / metresPer(r.unit);
  const dist = n * per;
  const total = r.marks[n - 1]!;
  const last = total - (r.marks[n - 2] ?? 0);
  if (r.sport === "ride") {
    const kmh = speedFrom(splitEvery(r.sport, r.unit) / Math.max(1, last), r.unit);
    return `${dist} ${unitWord(r.unit, dist)}. ${spokenTime(total)}. Last ${per} at ${kmh.toFixed(1)} ${r.unit === "mi" ? "miles" : "kilometres"} an hour.`;
  }
  return `${dist} ${unitWord(r.unit, dist)}. ${spokenTime(total)}. Last ${unitWord(r.unit, 1)} ${spokenTime(last)}.`;
}

/** Said when asked: "3.4 kilometres in 17 minutes 2. Pace 5 minutes 1 per kilometre." */
export function recordStatusLine(r: Recording): string {
  const d = r.metres / metresPer(r.unit);
  const dist = d < 0.1 ? `${Math.round(r.metres)} metres` : `${d.toFixed(1)} ${unitWord(r.unit, 2)}`;
  const time = spokenTime(movingSeconds(r));
  const pace = averagePace(r);
  if (pace === "–") return `${dist} in ${time}.`;
  if (r.sport === "ride") return `${dist} in ${time}. Average ${pace.replace("km/h", "kilometres an hour").replace("mph", "miles an hour")}.`;
  const [mm, ss] = pace.split(" ")[0]!.split(":");
  return `${dist} in ${time}. Pace ${Number(mm)} minutes ${Number(ss)} per ${unitWord(r.unit, 1)}.${r.paused ? " Paused." : ""}`;
}

export type RecordCommand = { kind: "pause" } | { kind: "resume" } | { kind: "status" } | { kind: "finish" } | { kind: "stopListening" };

/** A spoken phrase as a recording command, or null. Finishing by voice still asks to confirm on screen. */
export function parseRecordCommand(heard: string): RecordCommand | null {
  const t = ` ${wordsToDigits(heard)} `;
  if (/ (stop listening|hands free off|mic off|microphone off) /.test(t)) return { kind: "stopListening" };
  if (/ (finish|end|stop|save) (the )?(run|ride|walk|hike|activity|workout|recording) | finish /.test(t)) return { kind: "finish" };
  if (/ (pause|hold on|hang on|wait|stop) /.test(t)) return { kind: "pause" };
  if (/ (resume|continue|carry on|keep going|unpause|go|start) /.test(t)) return { kind: "resume" };
  if (/ (how far|distance|pace|speed|how long|time|status|where am i|how am i doing) /.test(t)) return { kind: "status" };
  return null;
}
