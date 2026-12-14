/* A trainer's own exercise videos: what can be uploaded, and how much storage each trainer may use.
   Mirrors the exercise-videos bucket and the quota trigger in supabase/migrations/20261216090000_exercise_videos.sql. */
import type { Exercise } from "./types";

export const CLIP_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
/** Largest single file the bucket takes. */
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
/** Longest clip: a demo, not a full session. */
export const VIDEO_MAX_SECONDS = 180;
/** Storage per trainer until plans are switched on. Plans will set their own (see the exercise library plan). */
export const VIDEO_QUOTA_BYTES = 5 * 1024 ** 3;

export interface VideoFacts {
  type: string;
  bytes: number;
  seconds: number;
}

const isVideoType = (type: string, name = "") =>
  (CLIP_TYPES as readonly string[]).includes(type) || (!type && /\.(mp4|mov|m4v|webm)$/i.test(name));

/** Why this clip can't be uploaded, or null. `used` is what the trainer already stores. */
export function clipProblem(v: VideoFacts, used = 0, quota = VIDEO_QUOTA_BYTES, name = ""): string | null {
  if (!isVideoType(v.type, name)) return "Choose a video: MP4, MOV (iPhone) or WebM.";
  if (v.bytes > VIDEO_MAX_BYTES) return `That clip is ${formatBytes(v.bytes)}. Keep it under ${formatBytes(VIDEO_MAX_BYTES)}: trim it, or film at 1080p or lower.`;
  if (!Number.isFinite(v.seconds) || v.seconds <= 0) return "That video can't be read. Try exporting it again as MP4.";
  if (v.seconds > VIDEO_MAX_SECONDS) return `Keep demos under ${VIDEO_MAX_SECONDS / 60} minutes. This one is ${formatSeconds(v.seconds)}.`;
  if (used + v.bytes > quota) return `This would take you past your ${formatBytes(quota)} of video storage. Delete or replace an older clip first.`;
  return null;
}

/** Bytes as people read them: 820 KB, 14.2 MB, 1.3 GB. */
export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(n < 10 * 1024 ** 2 ? 1 : 0)} MB`;
  return `${(n / 1024 ** 3).toFixed(1).replace(/\.0$/, "")} GB`;
}

export const formatSeconds = (s: number): string => {
  const t = Math.round(s);
  return t < 60 ? `${t} s` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/** Storage a trainer's own uploads use (archived ones too: their files are still kept). */
export const videoBytesUsed = (own: Exercise[]): number => own.reduce((sum, e) => sum + (e.upload?.bytes ?? 0), 0);

/** The share of the quota used, 0 to 1, for the storage meter. */
export const quotaShare = (used: number, quota = VIDEO_QUOTA_BYTES): number => Math.min(1, Math.max(0, used / quota));

/** Where a clip lives in storage: the trainer's own folder, so the rules can check the owner from the path. */
export function clipPaths(coachId: string, id: string, type: string): { video: string; poster: string } {
  const ext = type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4";
  return { video: `${coachId}/${id}.${ext}`, poster: `${coachId}/${id}.jpg` };
}

/** A clip is mp4 / mov / webm by its type, or by its name when the phone gives no type. */
export const videoTypeOf = (file: { type: string; name: string }): string =>
  file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : /\.webm$/i.test(file.name) ? "video/webm" : "video/mp4");
