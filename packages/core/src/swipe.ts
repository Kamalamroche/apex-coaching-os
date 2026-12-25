/** Swipe gestures used across the client app: up (start, open), left and right (next, back, a row's action).
    Pure, so the thresholds are tested once and every screen reads a swipe the same way. */

export type SwipeDir = "left" | "right" | "up" | "down";

export interface SwipeOptions {
  /** Distance in px that always counts as a swipe. */
  min?: number;
  /** A shorter, quick flick also counts: at least this many px… */
  flick?: number;
  /** …moving at least this fast, in px per ms. */
  speed?: number;
}

/** Which way a finished drag went, or null for a tap, a slow wander or a diagonal that is neither. The main axis
    must be clearly longer than the other (1.4×), so a page scroll never reads as a sideways swipe. */
export function swipeIntent(dx: number, dy: number, ms: number, { min = 56, flick = 28, speed = 0.45 }: SwipeOptions = {}): SwipeDir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const along = Math.max(ax, ay);
  const across = Math.min(ax, ay);
  if (along < flick || along < across * 1.4) return null;
  const fast = along / Math.max(ms, 1) >= speed;
  if (along < min && !fast) return null;
  if (ax >= ay) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** How far a swipe row has been pulled, from 0 to 1, against the distance that fires its action
    (30% of the row, between 72 and 120 px). At 1 the action fires when the finger lifts. */
export function swipeRowProgress(dx: number, width: number): number {
  const fire = Math.min(120, Math.max(72, width * 0.3));
  return Math.max(0, Math.min(1, Math.abs(dx) / fire));
}

/** Pulling past the fire point slows down, like a rubber band, so the row never flies off the screen. */
export function swipeRowOffset(dx: number, width: number): number {
  const fire = Math.min(120, Math.max(72, width * 0.3));
  const ax = Math.abs(dx);
  const eased = ax <= fire ? ax : fire + (ax - fire) * 0.35;
  return Math.sign(dx) * Math.min(eased, width * 0.6);
}
