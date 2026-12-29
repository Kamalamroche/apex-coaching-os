/** How far down a bottom sheet follows the finger: pulling up barely moves it, pulling down moves it fully. */
export function sheetOffset(dy: number): number {
  return dy > 0 ? dy : dy / 6;
}

/**
 * Whether letting go of a dragged bottom sheet closes it.
 * Closes on a long pull (a third of its height, or 140 px), or on a quick flick down.
 * `velocity` is px per ms, downward positive.
 */
export function sheetCloses(dy: number, velocity: number, height: number): boolean {
  if (dy <= 0) return false;
  if (dy > Math.min(140, height / 3)) return true;
  return dy > 30 && velocity > 0.5;
}
