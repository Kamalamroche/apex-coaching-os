/* Dash as a sticker on share cards (9 Dec 2026): the client's own card, with the coach's ostrich peeking in the corner.
   One small fun touch on every card makes APEX shares recognisable on Instagram and TikTok. Optional, on by default
   when the coach has Dash switched on. Uses the cut-outs in /dash/cut-<body>.webp. */

let cache: Record<string, Promise<HTMLImageElement | null>> = {};

export function loadDashSticker(body: "soft" | "fit" | "ripped" = "fit"): Promise<HTMLImageElement | null> {
  const src = `/dash/cut-${body}.webp`;
  cache[src] ??= new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
  return cache[src]!;
}

/** For tests and hot reload. */
export const resetDashStickers = () => { cache = {}; };

/**
 * Stamps Dash in a corner of a finished card: a white die-cut outline, a soft shadow and a slight tilt, like a real sticker.
 * `corner` picks where she peeks in; `size` is her height as a share of the card's width.
 */
export function stampDash(canvas: HTMLCanvasElement, img: HTMLImageElement, opts: { corner?: "top-right" | "bottom-left"; size?: number; tilt?: number } = {}) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const W = canvas.width, H = canvas.height;
  const h = W * (opts.size ?? 0.34);
  const w = h * (img.width / img.height);
  const pad = Math.round(h * 0.035);
  // The die-cut: the cut-out filled white, drawn a few pixels out all round.
  const off = document.createElement("canvas");
  off.width = Math.ceil(w + pad * 2);
  off.height = Math.ceil(h + pad * 2);
  const o = off.getContext("2d")!;
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    o.drawImage(img, pad + Math.cos(ang) * pad, pad + Math.sin(ang) * pad, w, h);
  }
  o.globalCompositeOperation = "source-in";
  o.fillStyle = "#FFFFFF";
  o.fillRect(0, 0, off.width, off.height);
  o.globalCompositeOperation = "source-over";
  o.drawImage(img, pad, pad, w, h);
  const corner = opts.corner ?? "top-right";
  const m = W * 0.05;
  const x = corner === "top-right" ? W - off.width - m : m;
  const y = corner === "top-right" ? m + W * 0.08 : H - off.height - m;
  g.save();
  g.translate(x + off.width / 2, y + off.height / 2);
  g.rotate(((opts.tilt ?? (corner === "top-right" ? 7 : -7)) * Math.PI) / 180);
  g.shadowColor = "rgba(0,0,0,.28)";
  g.shadowBlur = W * 0.02;
  g.shadowOffsetY = W * 0.008;
  g.drawImage(off, -off.width / 2, -off.height / 2);
  g.restore();
}
