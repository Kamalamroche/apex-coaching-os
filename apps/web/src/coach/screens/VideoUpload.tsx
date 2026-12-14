import { CLIP_TYPES, VIDEO_MAX_BYTES, VIDEO_QUOTA_BYTES, clipProblem, formatBytes, formatSeconds, ownExercises, quotaShare, videoBytesUsed, videoTypeOf, type UploadedVideo } from "@apex/core";
import { Icons } from "@apex/ui";
import { useRef, useState, type DragEvent } from "react";
import { useExerciseLibrary, useExercisesVersion } from "../exerciseLibraryContext";

/** Length and a cover frame (JPEG, about a second in) of a clip, read in the browser. Nothing leaves the device here. */
async function readClip(file: File): Promise<{ seconds: number; poster: Blob | null }> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((ok, bad) => { v.onloadedmetadata = () => ok(); v.onerror = () => bad(new Error("unreadable")); setTimeout(() => bad(new Error("timeout")), 15000); });
    const seconds = v.duration;
    let poster: Blob | null = null;
    try {
      v.currentTime = Math.min(1, seconds / 2);
      await new Promise<void>((ok) => { v.onseeked = () => ok(); setTimeout(ok, 4000); });
      const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight, 1));
      const c = document.createElement("canvas");
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      if (c.width && c.height) poster = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    } catch { /* no cover frame: the clip still uploads */ }
    return { seconds, poster };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** How much of the trainer's video storage is used. */
export function StorageMeter() {
  useExercisesVersion();
  const used = videoBytesUsed(ownExercises());
  const share = quotaShare(used);
  return (
    <div className="xl-meter" aria-label="Video storage">
      <div className="row" style={{ justifyContent: "space-between" }}><span className="tiny">Video storage</span><span className="tiny num">{formatBytes(used)} of {formatBytes(VIDEO_QUOTA_BYTES)}</span></div>
      <div className="xl-meter-bar"><i style={{ width: `${Math.max(share * 100, used ? 2 : 0)}%` }} className={share > 0.9 ? "full" : ""} /></div>
    </div>
  );
}

/** Pick or drop a clip, tick the rights box, and it uploads to the trainer's private folder. */
export function VideoUpload({ value, preview, onUploaded, onClear }: {
  value: UploadedVideo | null;
  /** A playable link for the current clip. */
  preview: string | null;
  onUploaded: (v: UploadedVideo, src: string, poster: string | null) => void;
  onClear: () => void;
}) {
  const lib = useExerciseLibrary();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const go = async (f: File, ok: boolean) => {
    setError(null);
    if (!ok) { setFile(f); return; }
    setBusy("Reading the clip…");
    try {
      const { seconds, poster } = await readClip(f);
      const problem = clipProblem({ type: videoTypeOf(f), bytes: f.size, seconds }, videoBytesUsed(ownExercises()), VIDEO_QUOTA_BYTES, f.name);
      if (problem) { setError(problem); return; }
      setBusy(`Uploading ${formatBytes(f.size)}…`);
      const v = await lib.api.uploadVideo(f, poster, Math.round(seconds));
      onUploaded({ path: v.path, posterPath: v.posterPath, seconds: v.seconds, bytes: v.bytes }, v.src, v.posterSrc);
      setFile(null);
    } catch (e) {
      setError(e instanceof Error && e.message !== "unreadable" && e.message !== "timeout" ? e.message : "That video can't be read here. Export it as MP4 and try again.");
    } finally {
      setBusy(null);
    }
  };
  const pick = (f: File | undefined) => { if (f) void go(f, rights); };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); };

  if (!lib.videos) {
    return <div className="xl-novideo"><Icons.upload width={22} height={22} /><span className="small">Video uploads switch on after the video storage SQL step.</span></div>;
  }
  if (value && preview) {
    return (
      <div className="xl-upl-done">
        <video className="xl-yt" style={{ objectFit: "cover" }} src={preview} controls playsInline preload="metadata" />
        <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span className="tiny num">{formatSeconds(value.seconds)} · {formatBytes(value.bytes)} · private to you and your clients</span>
          <span className="row" style={{ gap: 8 }}>
            <button className="btn ghost sm" onClick={() => input.current?.click()}>Replace</button>
            <button className="btn ghost sm" onClick={onClear}>Remove video</button>
          </span>
        </div>
        <input ref={input} type="file" accept={CLIP_TYPES.join(",") + ",.mov,.mp4,.webm"} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    );
  }
  return (
    <div className="xl-upl">
      <div
        className={`xl-drop${over ? " over" : ""}${busy ? " busy" : ""}`}
        onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        onClick={() => !busy && input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(k) => { if (k.key === "Enter" && !busy) input.current?.click(); }}
      >
        <Icons.upload width={26} height={26} />
        <b>{busy ?? (file ? file.name : "Drop a clip here, or tap to choose")}</b>
        <span className="tiny">MP4, MOV (iPhone) or WebM · up to {formatBytes(VIDEO_MAX_BYTES)} and 3 minutes</span>
      </div>
      <label className="xl-rights">
        <input type="checkbox" checked={rights} onChange={(e) => { setRights(e.target.checked); if (e.target.checked && file) void go(file, true); }} />
        <span className="small">I own this video, or have permission to use it, and the people in it agreed to be filmed.</span>
      </label>
      {file && !rights && !busy && <p className="tiny" style={{ margin: 0, color: "var(--warn)" }}>Tick the box above to upload {file.name}.</p>}
      {error && <p className="small" style={{ margin: 0, color: "var(--crit)" }} role="alert">{error}</p>}
      <StorageMeter />
      <input ref={input} type="file" accept={CLIP_TYPES.join(",") + ",.mov,.mp4,.webm"} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
