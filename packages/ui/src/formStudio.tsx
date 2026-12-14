import { ghostAt, type FormAnalysis, type Joint, type PoseFrame, type RepMetrics } from "@apex/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icons } from "./icons";
import { Label } from "./primitives";
import "./formStudio.css";

/* The coach's form studio: the client's own video with their body drawn on it (lines, joints, live angles,
   the bar path), coloured green for clean reps and red for reps with a fault, beside a dark panel of numbers
   that follows the video: score per rep, phase, an angle chart, bar speed now and a numbered list that matches
   the markers on the body. Everything shown is measured from the video (Data). */

const SIDE = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;

const JOINT_LABEL: Record<Joint, string> = { knee: "Knee", hip: "Hip", elbow: "Elbow" };

/** Index of the analysed frame nearest to time t. */
function frameAt(frames: { t: number }[], t: number): number {
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid]!.t < t) lo = mid + 1; else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1]!.t - t) < Math.abs(frames[lo]!.t - t)) return lo - 1;
  return lo;
}

type Phase = "Set-up" | "Lower" | "Bottom" | "Drive" | "Top";
const PHASES: Phase[] = ["Lower", "Bottom", "Drive", "Top"];
/** Where in the rep this moment is, from the driving joint's angle against the rep's own bottom and top. */
function phaseAt(rep: RepMetrics | undefined, t: number, angle: number | null | undefined, joint: Joint): Phase {
  if (!rep) return "Set-up";
  const lo = rep.bottomAngles[joint], hi = rep.topAngles[joint];
  if (angle != null && lo != null && hi != null) {
    const band = Math.max(6, (hi - lo) * 0.12);
    if (angle <= lo + band) return "Bottom";
    if (angle >= hi - band) return "Top";
  }
  return t > rep.upStart && t < rep.upEnd ? "Drive" : "Lower";
}

const fmt = (n: number | null | undefined, unit = "", d = 0) => (n == null ? "–" : `${n.toFixed(d)}${unit}`);

export function FormStudio({ src, poses, analysis: a, title }: { src: string; poses: PoseFrame[]; analysis: FormAnalysis; title?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(poses.at(-1)?.t ?? 0);
  const [aspect, setAspect] = useState(9 / 16);
  const [showGhost, setShowGhost] = useState(true);

  // Follow the video smoothly while it plays.
  useEffect(() => {
    let raf = 0;
    const tick = () => { const v = videoRef.current; if (v) setT(v.currentTime); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const i = poses.length ? frameAt(poses, t) : 0;
  const fm = a.frames[i];
  const repIx = fm?.rep ?? (() => { const done = a.reps.filter((r) => r.end <= t); return done.length ? done.at(-1)!.index : null; })();
  const rep = repIx != null ? a.reps[repIx] : undefined;
  const inRep = fm?.rep != null;
  const phase = phaseAt(inRep ? rep : undefined, t, fm?.[a.driver], a.driver);
  const showElbow = a.family !== "squat";
  const canGhost = a.reps.length >= 2 && a.bestRep != null;
  const ghost = useMemo(() => (showGhost && canGhost ? ghostAt(a, poses, t) : null), [showGhost, canGhost, a, poses, t]);

  // Draw the body for this moment.
  useEffect(() => {
    const c = canvasRef.current, root = rootRef.current;
    if (!c || !root) return;
    const w = c.clientWidth, h = c.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const pts = poses[i]?.points;
    if (!pts) return;
    const css = getComputedStyle(root);
    const col = (v: string) => css.getPropertyValue(v).trim() || "#fff";
    const line = !inRep ? "rgba(255,255,255,.92)" : rep?.good ? col("--fa-good") : col("--fa-bad");
    const S = SIDE[a.side];
    const P = (k: number) => { const p = pts[k]; return p && (p.visibility ?? 1) >= 0.3 ? { x: p.x * w, y: p.y * h } : null; };
    const chain = (ks: number[]) => {
      const ps = ks.map(P);
      for (const [stroke, width] of [["rgba(8,10,14,.45)", 7], [line, 4]] as const) {
        g.beginPath(); g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = stroke;
        let started = false;
        for (const p of ps) { if (!p) { started = false; continue; } if (!started) { g.moveTo(p.x, p.y); started = true; } else g.lineTo(p.x, p.y); }
        g.stroke();
      }
    };
    // The client's best rep, see-through, lined up on their feet; the biggest gap circled in red.
    if (ghost) {
      const G = (k: number) => { const p = ghost.points[k]; return p ? { x: p.x * w, y: p.y * h } : null; };
      g.save();
      g.setLineDash([7, 6]); g.lineCap = "round"; g.lineJoin = "round";
      for (const ks of [[S.shoulder, S.elbow, S.wrist], [S.shoulder, S.hip, S.knee, S.ankle]]) {
        const ps = ks.map(G);
        for (const [stroke, width] of [["rgba(8,10,14,.4)", 5.5], ["rgba(255,255,255,.95)", 3]] as const) {
          g.beginPath(); g.lineWidth = width; g.strokeStyle = stroke;
          let started = false;
          for (const p of ps) { if (!p) { started = false; continue; } if (!started) { g.moveTo(p.x, p.y); started = true; } else g.lineTo(p.x, p.y); }
          g.stroke();
        }
      }
      g.setLineDash([]);
      for (const k of [S.shoulder, S.elbow, S.wrist, S.hip, S.knee, S.ankle]) {
        const p = G(k); if (!p) continue;
        g.beginPath(); g.arc(p.x, p.y, 4, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,.9)"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "rgba(8,10,14,.5)"; g.stroke();
      }
      g.restore();
    }
    // Bar path for this rep so far (or the last second and a half between reps).
    const from = inRep && rep ? rep.start : t - 1.5;
    g.fillStyle = "rgba(255,255,255,.9)";
    for (let k = frameAt(poses, from); k <= i; k++) {
      const b = a.frames[k]?.bar;
      if (!b) continue;
      g.beginPath(); g.arc(b.x * w, b.y * h, 2.2, 0, Math.PI * 2); g.fill();
    }
    chain([S.shoulder, S.elbow, S.wrist]);
    chain([S.shoulder, S.hip, S.knee, S.ankle]);
    const dots = [S.shoulder, S.elbow, S.wrist, S.hip, S.knee, S.ankle].map(P);
    for (const p of dots) {
      if (!p) continue;
      g.beginPath(); g.arc(p.x, p.y, 5.5, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
      g.lineWidth = 2; g.strokeStyle = "rgba(8,10,14,.7)"; g.stroke();
    }
    const bar = fm?.bar;
    if (bar) { g.beginPath(); g.arc(bar.x * w, bar.y * h, 9, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = col("--fa-data"); g.stroke(); }
    // Numbered markers with the live angle, matching the list in the panel.
    const facing = (P(S.shoulder)?.x ?? 0) < (P(S.wrist)?.x ?? 0) ? 1 : -1;
    // In a back squat the hands just hold the bar, so the elbow angle means nothing to the coach: leave it out.
    const marks: [number, number, number | null | undefined][] = [[1, S.knee, fm?.knee], [2, S.hip, fm?.hip], ...(showElbow ? [[3, S.elbow, fm?.elbow] as [number, number, number | null | undefined]] : [])];
    g.font = `600 12px ${css.getPropertyValue("--num") || "monospace"}`;
    for (const [n, k, deg] of marks) {
      const p = P(k);
      if (!p) continue;
      const ox = p.x - facing * 30, oy = p.y;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ox, oy); g.lineWidth = 1.5; g.strokeStyle = "rgba(255,255,255,.75)"; g.stroke();
      g.beginPath(); g.arc(ox, oy, 11, 0, Math.PI * 2); g.fillStyle = col("--fa-mark"); g.fill();
      g.fillStyle = "#140600"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), ox, oy + 0.5);
      if (deg != null) {
        const label = `${Math.round(deg)}°`;
        const tw = g.measureText(label).width + 12;
        const lx = facing > 0 ? ox - 16 - tw : ox + 16;
        g.fillStyle = "rgba(8,10,14,.72)";
        g.beginPath(); g.roundRect(lx, oy - 10, tw, 20, 6); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(label, lx + 6, oy + 0.5);
      }
    }
    // The gap to the best rep: a red ring on the client's own body, and a line to where the best rep was.
    const gp = ghost?.gap;
    if (gp) {
      const p = P(gp.point), q = ghost.points[gp.point];
      if (p && q) {
        const qx = q.x * w, qy = q.y * h;
        g.save();
        g.setLineDash([3, 4]); g.lineWidth = 2; g.strokeStyle = col("--fa-bad");
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(qx, qy); g.stroke();
        g.setLineDash([]);
        g.beginPath(); g.arc(p.x, p.y, 18, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = "rgba(8,10,14,.45)"; g.stroke();
        g.beginPath(); g.arc(p.x, p.y, 18, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = col("--fa-bad"); g.stroke();
        const label = gp.cm != null ? `${gp.name} ${gp.cm} cm off best` : `${gp.name} off best`;
        g.font = `600 12px ${css.getPropertyValue("--ui") || "sans-serif"}`;
        const tw = g.measureText(label).width + 14;
        // On the side the client faces (the numbered markers sit behind them), level with the ring.
        const front = (P(S.shoulder)?.x ?? 0) < (P(S.wrist)?.x ?? 0) ? 1 : -1;
        const lx = Math.min(w - tw - 6, Math.max(6, front > 0 ? p.x + 26 : p.x - 26 - tw)), ly = p.y - 11;
        g.fillStyle = col("--fa-bad");
        g.beginPath(); g.roundRect(lx, ly, tw, 22, 11); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(label, lx + 7, ly + 11.5);
        g.restore();
      }
    }
  }, [i, t, a, poses, rep, inRep, fm, ghost, showElbow]);

  const toggle = () => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play(); else v.pause(); };
  const seek = (s: number) => { const v = videoRef.current; if (v) { v.currentTime = Math.max(0, Math.min(duration, s)); setT(v.currentTime); } };

  // The angle chart: the driving joint over the whole clip.
  const chart = useMemo(() => {
    const vals = a.frames.map((f) => f[a.driver]);
    const known = vals.filter((v): v is number => v != null);
    const lo = Math.max(0, Math.floor((Math.min(...known, 180) - 10) / 10) * 10);
    const hi = Math.min(180, Math.ceil((Math.max(...known, 0) + 5) / 10) * 10);
    const end = Math.max(0.01, a.frames.at(-1)?.t ?? 1);
    const X = (s: number) => (s / end) * 300;
    const Y = (v: number) => 80 - ((v - lo) / Math.max(1, hi - lo)) * 72;
    let d = "";
    a.frames.forEach((f, k) => { const v = vals[k]; if (v == null) return; d += `${d && vals[k - 1] != null ? "L" : "M"}${X(f.t).toFixed(1)},${Y(v).toFixed(1)}`; });
    return { d, X, Y, lo, hi, end };
  }, [a]);

  const speedNow = fm?.speed ?? null;
  const live: [number, string, number | null | undefined, string][] = [
    [1, "Knee", fm?.knee, "°"], [2, "Hip", fm?.hip, "°"], [3, "Elbow", fm?.elbow, "°"], [4, "Upper-body lean", fm?.lean, "°"],
  ].filter(([n]) => n !== 3 || showElbow) as [number, string, number | null | undefined, string][];
  const r = rep;
  return (
    <div className="fa-wrap"><div className="fa" ref={rootRef}>
      <div className="fa-stage" style={{ aspectRatio: String(aspect), width: `min(100%, ${Math.round(620 * aspect)}px)` }}>
        <video
          ref={videoRef} src={src} crossOrigin="anonymous" playsInline muted preload="auto"
          onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setAspect(v.videoWidth / v.videoHeight); if (v.duration) setDuration(v.duration); }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
          onClick={toggle}
        />
        <canvas ref={canvasRef} aria-hidden="true" />
        <div className="fa-controls">
          <button className="fa-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? <Icons.pause width={16} height={16} /> : <Icons.play width={16} height={16} />}</button>
          <input type="range" min={0} max={duration || 1} step={0.01} value={t} onChange={(e) => { videoRef.current?.pause(); seek(Number(e.target.value)); }} aria-label="Scrub through the video" />
          <span className="fa-time">{t.toFixed(1)} / {duration.toFixed(1)} s</span>
        </div>
      </div>

      <aside className="fa-panel" aria-label="Form numbers">
        <div className="fa-head">
          <div>
            <div className="fa-title">{title ?? a.exercise}</div>
            <div className="fa-sub">{a.side === "left" ? "Left" : "Right"} side · {a.reps.length ? `rep ${(repIx ?? 0) + 1} of ${a.reps.length}` : "no full reps found"}</div>
          </div>
          <div className={`fa-score ${r ? (r.good ? "ok" : "bad") : ""}`}><b>{r ? r.score : a.averageScore ?? "–"}</b><span>/100</span></div>
        </div>

        <div className="fa-phases" role="list">
          {PHASES.map((p) => <span key={p} role="listitem" className={p === phase ? "on" : ""}>{p}</span>)}
        </div>

        {a.reps.length > 0 && (
          <div className="fa-reps">
            {a.reps.map((x) => (
              <button key={x.index} className={`fa-rep ${x.index === repIx ? "on" : ""} ${x.good ? "ok" : "bad"}`} onClick={() => { videoRef.current?.pause(); seek(x.start); }}>
                <span>rep {x.index + 1}</span><b>{x.score}</b><i style={{ ["--w" as string]: `${x.score}%` }} />
              </button>
            ))}
          </div>
        )}

        {canGhost && (
          <div className="fa-ghost">
            <button className={`fa-toggle ${showGhost ? "on" : ""}`} onClick={() => setShowGhost((v) => !v)} aria-pressed={showGhost}>
              <span className="fa-ghost-key" aria-hidden="true" />Best rep ghost
            </button>
            <span className="fa-dim">
              {!showGhost ? "Off" : ghost ? (ghost.gap ? `Rep ${ghost.rep + 1} is the dashed body. Red ring: biggest gap.` : `Rep ${ghost.rep + 1} is the dashed body. A close match here.`) : repIx === a.bestRep && inRep ? `This is rep ${a.bestRep! + 1}, the best rep.` : "Shows during the other reps."}
            </span>
          </div>
        )}

        <div className="fa-chart">
          <div className="fa-row"><span>{JOINT_LABEL[a.driver]} angle</span><span className="fa-dim">{t.toFixed(1)} of {duration.toFixed(1)} s</span></div>
          <svg viewBox="0 0 300 84" preserveAspectRatio="none" role="img" aria-label={`${JOINT_LABEL[a.driver]} angle through the set`}>
            {a.reps.map((x) => <rect key={x.index} x={chart.X(x.start)} y={0} width={Math.max(1, chart.X(x.end) - chart.X(x.start))} height={84} className={x.index === repIx ? "band on" : "band"} />)}
            <line x1={0} x2={300} y1={chart.Y(chart.hi)} y2={chart.Y(chart.hi)} className="grid" />
            {a.reps.map((x) => <line key={`b${x.index}`} x1={chart.X(x.upStart)} x2={chart.X(x.upEnd)} y1={82} y2={82} className="lift" />)}
            <line x1={0} x2={300} y1={chart.Y(chart.lo)} y2={chart.Y(chart.lo)} className="grid" />
            <path d={chart.d} className="trace" />
            <line x1={chart.X(t)} x2={chart.X(t)} y1={0} y2={84} className="cursor" />
            {fm?.[a.driver] != null && <circle cx={chart.X(t)} cy={chart.Y(fm[a.driver]!)} r={3.5} className="dot" />}
          </svg>
          <div className="fa-row fa-dim"><span>{chart.lo}° to {chart.hi}°</span><span>{a.reps.length ? a.reps.map((x) => `rep ${x.index + 1}`).join(" · ") : ""}</span></div>
        </div>

        <div className="fa-big">
          <b>{speedNow == null ? "–" : Math.abs(speedNow).toFixed(2)}</b><span className="fa-unit">m/s</span>
          <span className={`fa-dir ${speedNow != null && speedNow > 0.05 ? "up" : speedNow != null && speedNow < -0.05 ? "down" : ""}`}>
            {speedNow != null && speedNow > 0.05 ? "▲" : speedNow != null && speedNow < -0.05 ? "▼" : "•"}
            <small>bar speed now<br />{speedNow != null && speedNow > 0.05 ? "bar rising" : speedNow != null && speedNow < -0.05 ? "bar lowering" : "holding"}</small>
          </span>
        </div>

        {r && (
          <>
            <div className="fa-label">Rep {r.index + 1} numbers</div>
            <div className="fa-stats">
              <div><small>Lowest {JOINT_LABEL[a.driver].toLowerCase()}</small><b>{fmt(r.bottomAngles[a.driver], "°")}</b></div>
              <div><small>Time up</small><b>{fmt(r.up, " s", 1)}</b></div>
              <div><small>Peak speed</small><b>{fmt(r.peakSpeed, " m/s", 2)}</b></div>
              <div><small>Bar travel</small><b>{fmt(r.travelCm, " cm")}</b></div>
            </div>
          </>
        )}

        <div className="fa-label">Live</div>
        <ul className="fa-live">
          {live.map(([n, name, v, u]) => <li key={n}><span className={n === 4 ? "fa-num fa-num-line" : "fa-num"} aria-hidden="true">{n === 4 ? "" : n}</span><span>{name}</span><b>{fmt(v ?? null, u)}</b></li>)}
        </ul>

        <div className="fa-foot">
          {r ? (r.faults.length ? r.faults.map((f) => <span key={f} className="fa-chip bad">{f}</span>) : <span className="fa-chip ok">Clean rep</span>) : null}
          {a.speedLossPct != null && <span className="fa-chip">{a.speedLossPct > 0 ? `Speed lost rep 1 → ${a.reps.length}: ${a.speedLossPct}%` : `No speed lost rep 1 → ${a.reps.length}`}</span>}
        </div>
        <div className="fa-note"><Label kind="data">Data</Label><span>Measured from the video on this device. {a.heightAssumed ? "Speeds assume a height of 170 cm." : `Scaled to ${a.heightCm} cm.`} {a.tracked} of {a.total} frames tracked.</span></div>
      </aside>
    </div></div>
  );
}
