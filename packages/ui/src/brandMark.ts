/** The APEX logo mark, drawn from one set of shapes everywhere it appears: the app header (Icons.logo), share and
 *  story images (canvas), the printable poster (SVG string) and the store icons (apps/web/public/icon.svg).
 *  Kamal's updated mark (7 Dec 2026): a soft, rounded orange summit with a blue peak inside and a second, smaller
 *  mountain on its left, each set apart by an even white gap. Traced from his artwork and rebuilt as clean geometry
 *  (60 degree sides, round corners). Fixed brand colours, the same in light and dark (tokens --logo-orange and
 *  --logo-blue). Coordinates are a 40 x 40 box; the mark spans x 3 to 37 and y 5.52 to 34.48. */
export const LOGO_ORANGE = "#EA5829";
export const LOGO_BLUE = "#1E4ACF";

/** The orange summit (two pieces: the A and the small mountain inside it). */
export const MARK_A = "M4.97 34.43C4.49 34.39 4.02 34.19 3.62 33.84C3.33 33.59 3.05 33.15 2.92 32.72C2.87 32.54 2.86 32.50 2.86 32.11C2.86 31.66 2.89 31.52 3.03 31.20C3.08 31.07 16.70 7.46 16.97 7.02C17.74 5.77 19.20 5.12 20.61 5.39C21.51 5.57 22.32 6.10 22.85 6.85C22.98 7.04 36.79 30.97 36.87 31.14C37.16 31.77 37.15 32.49 36.86 33.09C36.53 33.77 35.96 34.23 35.22 34.40C35.03 34.44 34.95 34.44 33.13 34.45C31.04 34.46 30.83 34.45 30.54 34.35C30.18 34.23 29.86 33.98 29.66 33.68C29.60 33.60 28.13 31.05 26.37 28.01C24.62 24.98 23.16 22.44 23.12 22.38C22.69 21.72 22.01 21.30 21.23 21.23C20.34 21.15 19.47 21.54 18.96 22.27C18.90 22.35 18.34 23.30 17.71 24.39C17.08 25.48 16.56 26.38 16.55 26.39C16.54 26.40 16.40 26.16 16.22 25.87C15.89 25.29 15.73 25.07 15.51 24.87C15.04 24.47 14.52 24.27 13.91 24.27C13.39 24.27 12.96 24.41 12.52 24.71C12.34 24.83 12.06 25.11 11.94 25.30C11.89 25.37 10.68 27.46 9.25 29.94L6.64 34.45 5.92 34.45C5.52 34.45 5.09 34.44 4.97 34.43ZM8.52 34.44C8.52 34.43 9.58 32.58 10.88 30.33C12.56 27.42 13.27 26.21 13.35 26.13C13.42 26.05 13.50 25.99 13.59 25.95C13.72 25.89 13.76 25.88 13.92 25.88C14.07 25.88 14.12 25.89 14.22 25.94C14.45 26.04 14.53 26.15 14.99 26.95C15.52 27.87 15.50 27.84 15.50 28.08C15.50 28.25 15.49 28.29 15.43 28.41C15.38 28.54 12.63 33.31 12.36 33.75C12.20 34.03 11.95 34.25 11.69 34.35C11.63 34.37 11.57 34.41 11.56 34.42C11.54 34.45 11.31 34.45 10.03 34.45C9.20 34.45 8.52 34.45 8.52 34.44Z";
/** The blue peak. */
export const MARK_PEAK = "M15.69 34.43C14.92 34.34 14.42 33.56 14.68 32.84C14.71 32.75 15.75 30.93 17.47 27.95C20.42 22.83 20.31 23.02 20.56 22.89C21.00 22.67 21.50 22.80 21.78 23.21C21.95 23.48 27.28 32.72 27.32 32.84C27.39 33.02 27.40 33.37 27.34 33.56C27.22 33.95 26.92 34.26 26.52 34.40C26.38 34.44 26.38 34.44 21.10 34.45C18.20 34.45 15.76 34.44 15.69 34.43Z";
/** The mark's bounds inside its 40 x 40 box. */
export const MARK_BOX = { left: 3, right: 37, top: 5.52, base: 34.48 };

/** The mark as an SVG string, for HTML that is not React (printable pages). */
export function markSvg(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="${MARK_A}" fill="${LOGO_ORANGE}" fill-rule="evenodd"/><path d="${MARK_PEAK}" fill="${LOGO_BLUE}"/></svg>`;
}

/** Draws the mark on a canvas with its top-left corner at (x, y), `size` pixels square. */
export function drawApexMark(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const k = size / 40;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = LOGO_ORANGE;
  c.fill(new Path2D(MARK_A), "evenodd");
  c.fillStyle = LOGO_BLUE;
  c.fill(new Path2D(MARK_PEAK));
  c.restore();
}

/* The APEX letters: the app's own heading type (Archivo Black, expanded, as in the header before the logo), turned
   into outlines so they look the same in the app, on canvas images, on the poster and in emails. A normal A.
   Cap height 100; widths are the font's advances plus its .02em letter spacing. */
const SP = 2.9;
const LETTERS: { w: number; d: string; kern: number }[] = [
  { w: 138.66, kern: -1.2, d: "M1.2 100 49.6 0H89.1L137.5 100H99L93 86.8H44L38.2 100ZM54.9 61.9H82.1L75.1 45.1Q74.7 43.9 74 41.9Q73.3 40 72.4 37.5Q71.5 35 70.7 32.6Q69.9 30.1 69.2 28.1H68.2Q67.3 30.5 66.1 33.7Q65 36.9 63.9 40Q62.8 43 61.9 45.1Z" },
  { w: 125.73, kern: SP, d: "M10.8 100V0H91.1Q101 0 108.6 4.4Q116.1 8.9 120.3 16.8Q124.6 24.7 124.6 35Q124.6 45.6 120.3 53.6Q116 61.6 108.4 66Q100.9 70.3 91.1 70.3H46.7V100ZM46.7 45.5H81.1Q86.6 45.5 89.3 42.9Q92 40.3 92 35.2Q92 31.7 90.8 29.4Q89.5 27.2 87.1 26Q84.7 24.9 81.1 24.9H46.7Z" },
  { w: 125, kern: SP, d: "M10.8 100V0H117.6V24.9H46.8V37.8H107.8V61.3H46.8V75.1H118.8V100Z" },
  { w: 139.68, kern: SP, d: "M1.7 100 49.4 48.4 6.1 0H52.5L72.1 23.7H73.3L94.2 0H136.6L93 46.9L140.6 100H94.3L70.5 71.8H69.2L44.5 100Z" },
];
/** The letters as one path, cap height 100, left edge at 0. */
export const WORD = (() => {
  let x = 0; const parts: string[] = [];
  for (const l of LETTERS) { x += l.kern; parts.push(`<path transform="translate(${+x.toFixed(2)} 0)" d="${l.d}"/>`); x += l.w; }
  return { width: x, paths: parts.join("") };
})();

/** Lockup geometry in a 40-high box: the mark, then the letters at two thirds of its height, centred on the
 *  pyramid's height (Kamal's choice: the name sits in the middle of the pyramid, not on its base line). */
export const LOCKUP = (() => {
  const { top, base, right } = MARK_BOX, cap = (base - top) * 0.66, k = cap / 100, x = right + cap * 0.36;
  return { k, x, y: (top + base) / 2 - cap / 2, width: +(x + WORD.width * k + 1).toFixed(2) };
})();

/** The full logo (mark and letters) as an SVG string. Letters take `ink`. */
export function logoSvg(height: number, ink: string): string {
  const w = (LOCKUP.width / 40) * height;
  return `<svg width="${+w.toFixed(1)}" height="${height}" viewBox="0 0 ${LOCKUP.width} 40" fill="none" role="img" aria-label="APEX">${markSvg(40).replace(/^<svg[^>]*>|<\/svg>$/g, "")}<g transform="translate(${LOCKUP.x} ${LOCKUP.y}) scale(${LOCKUP.k})" fill="${ink}" fill-rule="evenodd">${WORD.paths}</g></svg>`;
}

/** Draws the full logo on a canvas: (x, y) is the top-left, `height` the mark's box height. Returns the width. */
export function drawApexLogo(c: CanvasRenderingContext2D, x: number, y: number, height: number, ink: string): number {
  drawApexMark(c, x, y, height);
  const u = height / 40;
  c.save();
  c.translate(x + LOCKUP.x * u, y + LOCKUP.y * u);
  c.scale(LOCKUP.k * u, LOCKUP.k * u);
  c.fillStyle = ink;
  let lx = 0;
  for (const l of LETTERS) { lx += l.kern; c.save(); c.translate(lx, 0); c.fill(new Path2D(l.d), "evenodd"); c.restore(); lx += l.w; }
  c.restore();
  return (LOCKUP.width / 40) * height;
}
