/* Reads a form-check video frame by frame with the same pose model as the camera rep counter, on the coach's own
   device. Nothing is uploaded: the points stay in this tab and only the coach's reply is saved. */

import type { PoseFrame } from "@apex/core";
import { loadPose } from "./pose";

export interface TrackedVideo {
  frames: PoseFrame[];
  /** Width / height. */
  aspect: number;
  duration: number;
}

const FPS = 15;
const MAX_SECONDS = 60;

const once = (el: HTMLMediaElement, ev: string, ms = 15000) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(() => { el.removeEventListener(ev, ok); reject(new Error("The video took too long to load. Try again on a better connection.")); }, ms);
  const ok = () => { clearTimeout(t); el.removeEventListener(ev, ok); resolve(); };
  el.addEventListener(ev, ok);
});

/** Waits until the frame at the new position has been decoded, where the browser can tell us. */
function frameReady(video: HTMLVideoElement): Promise<void> {
  const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  if (!v.requestVideoFrameCallback) return new Promise((r) => setTimeout(r, 30));
  return new Promise((resolve) => {
    const t = setTimeout(resolve, 250);
    v.requestVideoFrameCallback!(() => { clearTimeout(t); resolve(); });
  });
}

/** Tracks the body in every 1/15 s of the video. `progress` gets 0..1. Stops early when `signal` aborts. */
export async function trackVideo(url: string, progress: (p: number) => void, signal?: AbortSignal): Promise<TrackedVideo> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  const loaded = once(video, "loadeddata", 30000);
  video.load();
  const [pose] = await Promise.all([loadPose(), loaded]);
  const duration = Math.min(video.duration || 0, MAX_SECONDS);
  if (!duration || !video.videoWidth) throw new Error("Couldn't read this video.");
  // The model wants timestamps that only ever go up, across every use of it in this tab.
  const base = Math.ceil(performance.now()) + 1000;
  const frames: PoseFrame[] = [];
  // Each seeked frame is copied to a canvas first: some browsers hand the model a stale picture from a hidden video.
  const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const g = canvas.getContext("2d", { willReadFrequently: false });
  if (!g) throw new Error("This browser can't read video frames.");
  const steps = Math.max(1, Math.floor(duration * FPS));
  for (let i = 0; i <= steps; i++) {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
    const t = Math.min(duration - 0.01, i / FPS);
    if (Math.abs(video.currentTime - t) > 0.001) {
      const seeked = once(video, "seeked");
      video.currentTime = t;
      await seeked;
      await frameReady(video);
    }
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const res = pose.detectForVideo(canvas, base + Math.round(t * 1000));
    const lm = res.landmarks?.[0];
    frames.push({ t: Math.round(t * 1000) / 1000, points: lm ? lm.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility })) : null });
    progress(i / steps);
  }
  const out = { frames, aspect: video.videoWidth / video.videoHeight, duration };
  video.removeAttribute("src");
  video.load();
  // Development only: lets the screenshot scripts check the tracked points.
  if (import.meta.env.DEV) (window as unknown as { __apexTrack?: TrackedVideo }).__apexTrack = out;
  return out;
}
