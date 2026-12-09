/* Dash's small moments (9 Dec 2026, Kamal, after the Levla podcast): the little details that make the app feel alive.
   - She greets the client by the time of day (a wave in the morning), once per part of the day.
   - She says short lines about the client's real day (water, streak, sessions), never made-up facts.
   - A tap on her gets a reaction.
   - New clients feel the app in the welcome flow before reaching it: three real first wins, then "Day 1 started".
   Pure: the app decides when to show them. Lines are kind and point at the coach's plan, never around it. */

export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

/** Her hello for this part of the day: a wave in the morning, a stretch after lunch, a yawn at night. */
export function dashGreeting(hour: number, name = ""): { part: DayPart; clip: string; line: string } {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const hi = first ? `, ${first}` : "";
  const part = dayPart(hour);
  switch (part) {
    case "morning": return { part, clip: "wave", line: `Morning${hi}! Dash is up and ready.` };
    case "afternoon": return { part, clip: "stretch", line: `Afternoon${hi}. Dash is stretching out the day.` };
    case "evening": return { part, clip: "wave", line: `Evening${hi}. Still time for a win today.` };
    default: return { part, clip: "sleepy", line: `Late one${hi}. Dash is yawning. Sleep counts too.` };
  }
}

/** What Dash knows about today, all optional: she only talks about what the app really has. */
export interface DashChatterInput {
  hour: number;
  water?: { ml: number; goal: number } | null;
  streakDays?: number;
  week?: { done: number; planned: number } | null;
  trainedToday?: boolean;
  plannedToday?: boolean;
  habits?: { done: number; due: number } | null;
  coach?: string;
}

/** Short lines from the client's real day, best first. The stage rotates through them. */
export function dashChatter(i: DashChatterInput): string[] {
  const coach = i.coach?.split(" ")[0] || "your coach";
  const out: string[] = [];
  if (i.trainedToday) out.push("Session done today. Dash saw every rep.");
  else if (i.plannedToday) out.push(i.hour >= 17 ? `${coach}'s session is still waiting. Dash is warming up.` : `${coach} has a session for you today.`);
  if (i.week && i.week.planned > 0) {
    const left = i.week.planned - i.week.done;
    out.push(left <= 0 ? `Every session this week done. ${i.week.done} of ${i.week.planned}.` : `${i.week.done} of ${i.week.planned} sessions this week. ${left} to go.`);
  }
  if (i.water && i.water.goal > 0) {
    const pct = i.water.ml / i.water.goal;
    // Where she'd like to be by now: an even pace from 08:00 to 21:00.
    const pace = Math.min(1, Math.max(0, (i.hour - 8) / 13));
    if (pct >= 1) out.push("Water goal done. Dash is full to the neck.");
    else if (pct + 0.2 < pace) out.push(`Dash is thirsty. ${Math.round(pct * 100)}% of your water so far.`);
    else if (i.water.ml > 0) out.push(`${(i.water.ml / 1000).toFixed(1)} L down. Dash is filling up nicely.`);
  }
  if (i.habits && i.habits.due > 0) {
    out.push(i.habits.done >= i.habits.due ? "Every habit ticked. Dash is buzzing." : `${i.habits.done} of ${i.habits.due} habits ticked. Small wins add up.`);
  }
  if ((i.streakDays ?? 0) >= 2) out.push(`${i.streakDays} days in a row. Dash is getting stronger with you.`);
  return out;
}

/** Her reactions when tapped, in turn, so a few taps show off a few moves. */
export const DASH_POKES = ["flex", "cheer", "balance", "dance", "wave"] as const;
export function dashPoke(n: number): string {
  return DASH_POKES[((n % DASH_POKES.length) + DASH_POKES.length) % DASH_POKES.length]!;
}

/** The three first wins in the welcome flow: one real log, one promise, one high five. */
export type FirstWinId = "water" | "ready" | "five";
export interface FirstWin { id: FirstWinId; label: string; hint: string; clip: string; line: string }

export function firstWins(coach = ""): FirstWin[] {
  const c = coach.split(" ")[0] || "your coach";
  return [
    { id: "water", label: "Drink a glass of water", hint: "Logs 250 ml for today", clip: "drink", line: "First drink logged. Dash is filling up." },
    { id: "ready", label: `I'm ready for ${c}'s plan`, hint: "Starts your streak today", clip: "flex", line: "Day 1. Dash is flexing for you." },
    { id: "five", label: "High five Dash", hint: "She's been waiting", clip: "cheer", line: "High five! You two are a team now." },
  ];
}

/** The line once every first win is done. */
export const FIRST_WINS_DONE = { clip: "dance", title: "Day 1 started", line: "Three wins before you've even started. Dash is dancing." };
