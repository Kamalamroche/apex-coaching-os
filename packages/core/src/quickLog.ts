import type { ClientFeature } from "./clientFeatures";

export type QuickLogId = "workout" | "checkin" | "weight" | "photo" | "food" | "water" | "message";

export interface QuickLogItem { id: QuickLogId; label: string; sub: string }

const ALL: (QuickLogItem & { needs?: ClientFeature })[] = [
  { id: "workout", label: "Start workout", sub: "Today's session" },
  { id: "checkin", label: "Check in", sub: "How your week went" },
  { id: "weight", label: "Log weight", sub: "And measurements" },
  { id: "food", label: "Log food", sub: "Meal or snack", needs: "nutrition" },
  { id: "water", label: "Water and habits", sub: "Tick off your day", needs: "habits" },
  { id: "photo", label: "Progress photo", sub: "Only you and your coach" },
  { id: "message", label: "Message coach", sub: "Ask anything" },
];

/**
 * The one-thumb "+" menu: the things a client logs most, in the order they use them.
 * Items behind a coach switch only show when the coach has it on.
 */
export function quickLogItems(on: (f: ClientFeature) => boolean): QuickLogItem[] {
  return ALL.filter((i) => !i.needs || on(i.needs)).map(({ needs: _n, ...i }) => i);
}
