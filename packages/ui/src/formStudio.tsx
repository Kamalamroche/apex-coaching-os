import { ghostAt, repChecks, type FormAnalysis, type Joint, type PoseFrame, type RepMetrics } from "@apex/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icons } from "./icons";
import { Label } from "./primitives";
import "./formStudio.css";

/* The coach's form studio, built like a broadcast graphic: the client's own video with their body drawn on it
   (legs in green, trunk and arms in orange, hollow joints, numbered markers with live angles, the bar path), and a
   frosted panel of numbers that follows the video: score, phase, every rep with its checks, an angle chart with
   bar speed under it, speed now, the rep's numbers and a live list that matches the markers on the body.
   The video's own frame, blurred, fills the space around it, so the studio always looks like one picture.
   Everything shown is measured from the video (Data). */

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
const pad = (n: number) => String(n).padStart(2, "0");

export function FormStudio({ src, poses, analysis: a, title }: { src: string; poses: PoseFrame[]; analysis: FormAnalysis; title?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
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
  // Which way the client faces, for the whole clip (nose ahead of the hips), so labels never jump sides.
  const facing = useMemo(() => {
    const hip = SIDE[a.side].hip;
    let sum = 0;
    for (const f of poses) { const n = f.points?.[0], hp = f.points?.[hip]; if (n && hp) sum += n.x - hp.x; }
    return sum >= 0 ? 1 : -1;
  }, [poses, a.side]);
  const ghost = useMemo(() => (showGhost && canGhost ? ghostAt(a, poses, t) : null), [showGhost, canGhost, a, poses, t]);

  // The blurred backdrop: the current frame, drawn tiny and blurred by CSS.
  useEffect(() => {
    const v = videoRef.current, c = backRef.current;
    if (!v || !c || v.readyState < 2) return;
    const g = c.getContext("2d");
    try { g?.drawImage(v, 0, 0, c.width, c.height); } catch { /* a video without CORS can't be read: the plain backdrop stays */ }
  }, [t]);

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
    const LEG = col("--fa-leg"), TRUNK = col("--fa-mark"), DATA = col("--fa-data"), BAD = col("--fa-bad");
    const S = SIDE[a.side];
    const P = (k: number) => { const p = pts[k]; return p && (p.visibility ?? 1) >= 0.3 ? { x: p.x * w, y: p.y * h } : null; };
    const path = (ps: ({ x: number; y: number } | null)[]) => {
      g.beginPath();
      let started = false;
      for (const p of ps) { if (!p) { started = false; continue; } if (!started) { g.moveTo(p.x, p.y); started = true; } else g.lineTo(p.x, p.y); }
    };
    const limb = (ks: number[], colour: string, width: number) => {
      const ps = ks.map(P);
      g.lineCap = "round"; g.lineJoin = "round";
      path(ps); g.lineWidth = width + 4; g.strokeStyle = "rgba(8,10,14,.5)"; g.stroke();
      path(ps); g.lineWidth = width; g.strokeStyle = colour; g.stroke();
    };

    // The client's best rep, see-through and dashed, lined up on their feet.
    if (ghost) {
      const G = (k: number) => { const p = ghost.points[k]; return p ? { x: p.x * w, y: p.y * h } : null; };
      g.save();
      g.setLineDash([7, 6]); g.lineCap = "round"; g.lineJoin = "round";
      const chains = showElbow ? [[S.shoulder, S.elbow, S.wrist], [S.shoulder, S.hip, S.knee, S.ankle]] : [[S.shoulder, S.hip, S.knee, S.ankle]];
      for (const ks of chains) {
        const ps = ks.map(G);
        path(ps); g.lineWidth = 5.5; g.strokeStyle = "rgba(8,10,14,.35)"; g.stroke();
        path(ps); g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.92)"; g.stroke();
      }
      g.setLineDash([]);
      for (const k of [S.shoulder, S.hip, S.knee, S.ankle]) {
        const p = G(k); if (!p) continue;
        g.beginPath(); g.arc(p.x, p.y, 4, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,.9)"; g.fill();
      }
      g.restore();
    }

    // Bar path for this rep so far (or the last second and a half between reps): small hollow beads on a dotted line.
    const from = inRep && rep ? rep.start : t - 1.5;
    const trail: { x: number; y: number }[] = [];
    for (let k = frameAt(poses, from); k <= i; k++) { const b = a.frames[k]?.bar; if (b) trail.push({ x: b.x * w, y: b.y * h }); }
    if (trail.length > 1) {
      g.save(); g.setLineDash([2, 4]); g.lineWidth = 1.5; g.strokeStyle = "rgba(255,255,255,.75)";
      path(trail); g.stroke(); g.restore();
      trail.forEach((p, k) => {
        if (k % 3) return;
        g.beginPath(); g.arc(p.x, p.y, 3.2, 0, Math.PI * 2); g.fillStyle = "rgba(8,10,14,.55)"; g.fill();
        g.lineWidth = 1.4; g.strokeStyle = "rgba(255,255,255,.9)"; g.stroke();
      });
    }

    // The body: legs green, trunk and arms orange.
    if (showElbow) limb([S.shoulder, S.elbow, S.wrist], TRUNK, 3.5);
    limb([S.shoulder, S.hip], TRUNK, 4.5);
    limb([S.hip, S.knee, S.ankle], LEG, 4.5);
    const joints = showElbow ? [S.shoulder, S.elbow, S.wrist, S.hip, S.knee, S.ankle] : [S.shoulder, S.hip, S.knee, S.ankle];
    for (const k of joints) {
      const p = P(k); if (!p) continue;
      g.beginPath(); g.arc(p.x, p.y, 6.5, 0, Math.PI * 2); g.fillStyle = "rgba(8,10,14,.88)"; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke();
    }
    const bar = fm?.bar;
    if (bar) {
      g.beginPath(); g.arc(bar.x * w, bar.y * h, 10, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = DATA; g.stroke();
      g.beginPath(); g.arc(bar.x * w, bar.y * h, 3, 0, Math.PI * 2); g.fillStyle = DATA; g.fill();
    }

    // Numbered markers with the live angle, in the colour of their part of the body, matching the list in the panel.
    const behind = -facing; // markers and labels go behind the client, so the front of the body stays clear
    // The knee's marker sits in front of the knee (the open side), the hip's and elbow's behind the body.
    const marks: [number, number, number | null | undefined, string, number][] = [[1, S.knee, fm?.knee, LEG, -behind], [2, S.hip, fm?.hip, TRUNK, behind]];
    if (showElbow) marks.push([3, S.elbow, fm?.elbow, TRUNK, behind]);
    for (const [n, k, deg, colour, side] of marks) {
      const p = P(k);
      if (!p) continue;
      const ox = p.x + side * 34, oy = p.y;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ox, oy); g.lineWidth = 2; g.strokeStyle = colour; g.stroke();
      g.beginPath(); g.arc(ox, oy, 12, 0, Math.PI * 2); g.fillStyle = colour; g.fill();
      g.lineWidth = 2; g.strokeStyle = "rgba(8,10,14,.85)"; g.stroke();
      g.font = `800 13px ${css.getPropertyValue("--ui") || "sans-serif"}`;
      g.fillStyle = "#0B0D10"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), ox, oy + 0.5);
      if (deg != null) {
        const label = `${Math.round(deg)}°`;
        g.font = `700 13px ${css.getPropertyValue("--num") || "monospace"}`;
        const tw = g.measureText(label).width + 14;
        const lx = side > 0 ? ox + 17 : ox - 17 - tw;
        g.fillStyle = "rgba(8,10,14,.78)";
        g.beginPath(); g.roundRect(lx, oy - 11, tw, 22, 5); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(label, lx + 7, oy + 0.5);
      }
    }

    // The gap to the best rep: a red ring on the client's own body, and a line to where the best rep was.
    const gp = ghost?.gap;
    if (gp) {
      const p = P(gp.point), q = ghost.points[gp.point];
      if (p && q) {
        const qx = q.x * w, qy = q.y * h;
        g.save();
        g.setLineDash([3, 4]); g.lineWidth = 2; g.strokeStyle = BAD;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(qx, qy); g.stroke();
        g.setLineDash([]);
        g.beginPath(); g.arc(p.x, p.y, 19, 0, Math.PI * 2); g.lineWidth = 4; g.strokeStyle = "rgba(8,10,14,.45)"; g.stroke();
        g.beginPath(); g.arc(p.x, p.y, 19, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = BAD; g.stroke();
        const label = gp.cm != null ? `${gp.name} ${gp.cm} cm off best` : `${gp.name} off best`;
        g.font = `700 12px ${css.getPropertyValue("--ui") || "sans-serif"}`;
        const tw = g.measureText(label).width + 16;
        const lx = Math.min(w - tw - 8, Math.max(8, behind > 0 ? p.x - 26 - tw : p.x + 26)), ly = p.y - 12;
        g.fillStyle = BAD;
        g.beginPath(); g.roundRect(lx, ly, tw, 24, 12); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(label, lx + 8, ly + 12.5);
        g.restore();
      }
    }
  }, [i, t, a, poses, rep, inRep, fm, ghost, showElbow, facing]);

  const toggle = () => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play(); else v.pause(); };
  const seek = (s: number) => { const v = videoRef.current; if (v) { v.currentTime = Math.max(0, Math.min(duration, s)); setT(v.currentTime); } };

  // The chart: the driving joint over the whole clip, with bar speed underneath.
  const chart = useMemo(() => {
    const vals = a.frames.map((f) => f[a.driver]);
    const known = vals.filter((v): v is number => v != null);
    const lo = Math.max(0, Math.floor((Math.min(...known, 180) - 10) / 10) * 10);
    const hi = Math.min(180, Math.ceil((Math.max(...known, 0) + 5) / 10) * 10);
    const end = Math.max(0.01, a.frames.at(-1)?.t ?? 1);
    const X = (s: number) => 28 + (s / end) * 272;
    const Y = (v: number) => 84 - ((v - lo) / Math.max(1, hi - lo)) * 70;
    const pts = a.frames.map((f, k) => (vals[k] == null ? null : [X(f.t), Y(vals[k]!)] as const));
    const line = (upto: number) => {
      let d = "";
      pts.forEach((p, k) => { if (!p || a.frames[k]!.t > upto) return; d += `${d && pts[k - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`; });
      return d;
    };
    const speeds = a.frames.map((f) => (f.speed == null ? 0 : Math.abs(f.speed)));
    const top = Math.max(0.2, ...speeds);
    const SY = (v: number) => 128 - (v / top) * 26;
    let sp = `M28,128`;
    a.frames.forEach((f, k) => { sp += `L${X(f.t).toFixed(1)},${SY(speeds[k]!).toFixed(1)}`; });
    sp += `L300,128Z`;
    return { X, Y, lo, hi, end, line, sp, full: line(Infinity) };
  }, [a]);

  const speedNow = fm?.speed ?? null;
  const live = ([
    [1, "Knee", fm?.knee, "°", "leg"], [2, "Hip", fm?.hip, "°", "trunk"], [3, "Elbow", fm?.elbow, "°", "trunk"], [4, "Upper-body lean", fm?.lean, "°", "line"],
  ] as [number, string, number | null | undefined, string, string][]).filter(([n]) => n !== 3 || showElbow);
  const r = rep;
  const fault = inRep && r && r.faults[0];
  const dir = speedNow != null && speedNow > 0.05 ? "up" : speedNow != null && speedNow < -0.05 ? "down" : "";

  return (
    <div className="fa-wrap"><div className="fa" ref={rootRef}>
      <canvas ref={backRef} className="fa-back" width={48} height={48} aria-hidden="true" />
      <div className="fa-stagewrap">
        <div className="fa-stage" style={{ aspectRatio: String(aspect) }}>
          <video
            ref={videoRef} src={src} crossOrigin="anonymous" playsInline muted preload="auto"
            onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setAspect(v.videoWidth / v.videoHeight); if (v.duration) setDuration(v.duration); }}
            onLoadedData={() => setT((x) => x + 0)}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
            onClick={toggle}
          />
          <canvas ref={canvasRef} aria-hidden="true" />
          <div className="fa-hud">
            <span>{a.reps.length && repIx != null ? `REP ${pad(repIx + 1)}/${pad(a.reps.length)}` : "SET-UP"}</span>
            <span>{t.toFixed(1)} S</span>
          </div>
          {fault && <div className="fa-flag">{fault}</div>}
          <div className="fa-controls">
            <button className="fa-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? <Icons.pause width={16} height={16} /> : <Icons.play width={16} height={16} />}</button>
            <input type="range" min={0} max={duration || 1} step={0.01} value={t} onChange={(e) => { videoRef.current?.pause(); seek(Number(e.target.value)); }} aria-label="Scrub through the video" />
            <span className="fa-time">{t.toFixed(1)} / {duration.toFixed(1)} s</span>
          </div>
        </div>
      </div>

      <aside className="fa-panel" aria-label="Form numbers">
        <div className="fa-head">
          <div>
            <div className="fa-title">{title ?? a.exercise}</div>
            <div className="fa-sub">side view · {a.reps.length ? `rep ${(repIx ?? 0) + 1} of ${a.reps.length}` : "no full reps found"}</div>
          </div>
          <div className={`fa-score ${r ? (r.good ? "ok" : "bad") : ""}`}><b>{r ? r.score : a.averageScore ?? "–"}</b><span>/100</span></div>
        </div>

        <div className="fa-phases" role="list">
          {PHASES.map((p) => <span key={p} role="listitem" className={p === phase ? "on" : ""}>{p.toLowerCase()}</span>)}
        </div>

        {a.reps.length > 0 && (
          <div className="fa-reps">
            {a.reps.map((x) => (
              <button key={x.index} className={`fa-rep ${x.index === repIx ? "on" : ""} ${x.good ? "ok" : "bad"}`} onClick={() => { videoRef.current?.pause(); seek(x.start); }}>
                <span className="fa-rep-top"><span>rep {x.index + 1}</span><b>{x.score}</b></span>
                <span className="fa-checks" aria-label={repChecks(a, x).map((c) => `${c.label} ${c.ok == null ? "not checked" : c.ok ? "good" : "fault"}`).join(", ")}>
                  {repChecks(a, x).map((c) => <i key={c.label} className={c.ok == null ? "na" : c.ok ? "ok" : "bad"} title={c.label} />)}
                </span>
              </button>
            ))}
          </div>
        )}

        {canGhost && (
          <div className="fa-ghost">
            <button className={`fa-toggle ${showGhost ? "on" : ""}`} onClick={() => setShowGhost((v) => !v)} aria-pressed={showGhost}>
              <span className="fa-ghost-key" aria-hidden="true" />Best rep ghost
            </button>
            <span className="fa-ghost-note">
              {!showGhost ? "Off" : ghost ? (ghost.gap ? `Dashed: rep ${ghost.rep + 1}, the best. Red ring: biggest gap.` : `Dashed: rep ${ghost.rep + 1}, the best. A close match here.`) : repIx === a.bestRep && inRep ? `This is rep ${a.bestRep! + 1}, the best rep.` : "Shows during the other reps."}
            </span>
          </div>
        )}

        <div className="fa-chart">
          <div className="fa-h"><span>{JOINT_LABEL[a.driver]} angle and bar speed</span><span className="fa-dim">{t.toFixed(1)} of {duration.toFixed(1)} s</span></div>
          <svg viewBox="0 0 300 132" preserveAspectRatio="none" role="img" aria-label={`${JOINT_LABEL[a.driver]} angle through the set, with bar speed under it`}>
            {a.reps.map((x) => <rect key={x.index} x={chart.X(x.start)} y={0} width={Math.max(1, chart.X(x.end) - chart.X(x.start))} height={132} className={x.index === repIx ? "band on" : "band"} />)}
            <line x1={28} x2={300} y1={chart.Y(chart.hi)} y2={chart.Y(chart.hi)} className="grid" />
            <line x1={28} x2={300} y1={chart.Y(chart.lo)} y2={chart.Y(chart.lo)} className="grid" />
            <line x1={28} x2={300} y1={128} y2={128} className="grid solid" />
            <path d={chart.full} className="trace" />
            <path d={chart.line(t)} className="trace done" />
            <path d={chart.sp} className="speed" clipPath="url(#fa-past)" />
            <path d={chart.sp} className="speed later" />
            <clipPath id="fa-past"><rect x={0} y={0} width={chart.X(t)} height={132} /></clipPath>
            <line x1={chart.X(t)} x2={chart.X(t)} y1={0} y2={132} className="cursor" />
            {fm?.[a.driver] != null && <circle cx={chart.X(t)} cy={chart.Y(fm[a.driver]!)} r={3.5} className="dot" />}
          </svg>
          <div className="fa-axis">
            <span style={{ top: `${(chart.Y(chart.hi) / 132) * 100}%` }}>{chart.hi}°</span>
            <span style={{ top: `${(chart.Y(chart.lo) / 132) * 100}%` }}>{chart.lo}°</span>
            <span style={{ top: `${(114 / 132) * 100}%` }}>m/s</span>
            {a.reps.map((x) => <b key={x.index} style={{ left: `${(chart.X(x.start) / 300) * 100}%` }}>{x.index + 1}</b>)}
          </div>
        </div>

        <div className="fa-big">
          <b>{speedNow == null ? "–" : Math.abs(speedNow).toFixed(2)}</b>
          <span className="fa-unit"><i className={`fa-tri ${dir}`} aria-hidden="true" />m/s</span>
          <span className={`fa-dir ${dir}`}>bar speed now<b>{dir === "up" ? "bar rising" : dir === "down" ? "bar lowering" : "bar holding"}</b></span>
        </div>

        {r && (
          <div>
            <div className="fa-h"><span>Rep {r.index + 1} numbers</span></div>
            <div className="fa-stats">
              <div><small>Lowest {JOINT_LABEL[a.driver].toLowerCase()}</small><b>{fmt(r.bottomAngles[a.driver], "°")}</b></div>
              <div><small>Time up</small><b>{fmt(r.up, " s", 1)}</b></div>
              <div><small>Peak speed</small><b>{fmt(r.peakSpeed, " m/s", 2)}</b></div>
              <div><small>Bar travel</small><b>{fmt(r.travelCm, " cm")}</b></div>
            </div>
          </div>
        )}

        <div>
          <div className="fa-h"><span>Live</span><span className="fa-dim">now</span></div>
          <ul className="fa-live">
            {live.map(([n, name, v, u, kind]) => <li key={n}><span className={`fa-num ${kind}`} aria-hidden="true">{n === 4 ? "" : n}</span><span>{name}</span><b>{fmt(v ?? null, u)}</b></li>)}
          </ul>
        </div>

        <div className="fa-foot">
          {r ? (r.faults.length ? r.faults.map((f) => <span key={f} className="fa-chip bad">{f}</span>) : <span className="fa-chip ok">Clean rep</span>) : null}
          {a.speedLossPct != null && <span className="fa-chip">{a.speedLossPct > 0 ? `Speed lost rep 1 → ${a.reps.length}: ${a.speedLossPct}%` : `No speed lost rep 1 → ${a.reps.length}`}</span>}
        </div>
        <div className="fa-note"><Label kind="data">Data</Label><span>Measured from the video on this device. {a.heightAssumed ? "Speeds assume a height of 170 cm." : `Scaled to ${a.heightCm} cm.`} {a.tracked} of {a.total} frames tracked.</span></div>
      </aside>
    </div></div>
  );
}
