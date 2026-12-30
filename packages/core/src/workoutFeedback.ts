/* One-tap feedback on a finished workout. The coach sees the session in the Brief and picks one of a few
   replies written from what was actually logged: a personal best, a hard session, the client's own note,
   more done than last time. Rule-based, no paid AI. The coach can edit before sending; the UI labels it
   "AI suggestion". Pure, tested. */

import type { SessionLog } from "./types";

export type FeedbackKind = "pb" | "hard" | "note" | "more" | "steady" | "short";

export interface FeedbackOption {
  kind: FeedbackKind;
  /** Chip text, two or three words. */
  label: string;
  text: string;
}

const kgText = (kg: number) => `${Math.round(kg).toLocaleString("en-GB")} kg`;

/** Up to three replies, best match first. */
export function workoutFeedback(log: SessionLog, first: string): FeedbackOption[] {
  const name = first.trim() || "there";
  const out: FeedbackOption[] = [];
  const bests = log.summary?.bests ?? [];
  if (bests.length || log.prs > 0) {
    const b = bests[0];
    out.push({
      kind: "pb", label: "Praise the PB",
      text: b ? `New best on ${b.exercise}, ${name}: ${kgText(b.kg)}${b.previousKg ? `, up from ${kgText(b.previousKg)}` : ""}. That's the work paying off. Brilliant.`
        : `A personal best in ${log.workoutName} today, ${name}. That's the work paying off. Brilliant.`,
    });
  }
  if (log.note?.trim()) {
    const note = log.note.trim().replace(/\s+/g, " ");
    const short = note.length > 60 ? `${note.slice(0, 57).trimEnd()}…` : note;
    out.push({ kind: "note", label: "Answer the note", text: `Thanks for the note, ${name} ("${short}"). I've read it and I'll factor it into your next session.` });
  }
  if (log.rpe >= 9) {
    out.push({ kind: "hard", label: "Hard one", text: `That was a tough one at RPE ${log.rpe}, ${name}, and you still finished it. Eat well and get a good night's sleep tonight. I'll keep an eye on it next week.` });
  }
  const vs = log.summary?.vsLast;
  if (vs && vs.volumeKg > 0) {
    out.push({ kind: "more", label: "More than last time", text: `${kgText(vs.volumeKg)} more lifted than last time, ${name}. Steady progress like this is exactly what we want.` });
  }
  if (log.sets > 0 && log.minutes > 0 && log.minutes < 25) {
    out.push({ kind: "short", label: "Short but done", text: `Short and sharp, ${name}: ${log.sets} sets in ${log.minutes} minutes still counts. Well done for fitting it in.` });
  }
  out.push({ kind: "steady", label: "Great session", text: `Great session, ${name}. ${log.workoutName} done: ${log.sets} sets${log.volumeKg ? `, ${kgText(log.volumeKg)} moved` : ""}. Keep it going.` });
  return out.slice(0, 3);
}
