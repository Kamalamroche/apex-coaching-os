/* Dash's challenges (9 Dec 2026, Kamal: "more life and dopamine, keep the client challenged and having fun").
   Three small loops, all built on what the COACH planned, never around it:
   - A daily quest: one thing for today, picked from the coach's plan (the session first, then water, habits or the rings).
     Done, it unlocks a mystery box.
   - The box holds a random reward: kit for Dash's wardrobe or a new move she does when tapped. Not knowing what's
     inside is the fun part; a rare one is guaranteed every fifth box, so luck never runs dry for long.
   - A race track on the coach's challenges: Dash runs alongside the client's progress to the finish line.
   Pure and tested; the app keeps what was opened. */

export type QuestId = "session" | "water" | "habits" | "rings";

export interface QuestInput {
  /** YYYY-MM-DD: the same day always gives the same quest. */
  day: string;
  plannedToday?: boolean;
  trainedToday?: boolean;
  water?: { ml: number; goal: number } | null;
  habits?: { done: number; due: number } | null;
  rings?: { closed: number; total: number } | null;
  coach?: string;
}

export interface DashQuest {
  id: QuestId;
  title: string;
  /** "1.2 of 2.5 L", "2 of 4 ticked". */
  detail: string;
  /** 0..1 */
  progress: number;
  done: boolean;
}

/** A small, stable number from a string, so the same day picks the same quest and the same box. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const litres = (ml: number) => `${(Math.round(ml / 100) / 10).toFixed(1).replace(/\.0$/, "")}`;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Today's quest. On a training day it's always the coach's session. Otherwise one of water, habits or the rings,
 * whichever the client has, chosen by the date so it changes day to day but not on every visit. Null when there's nothing to set.
 */
export function dashQuest(i: QuestInput): DashQuest | null {
  const coach = i.coach?.split(" ")[0] || "your coach";
  if (i.plannedToday || i.trainedToday) {
    const done = !!i.trainedToday;
    return { id: "session", title: `Finish ${coach}'s session`, detail: done ? "Done today" : "Planned for today", progress: done ? 1 : 0, done };
  }
  const options: DashQuest[] = [];
  if (i.water && i.water.goal > 0) {
    const p = clamp01(i.water.ml / i.water.goal);
    options.push({ id: "water", title: `Drink ${litres(i.water.goal)} L of water`, detail: `${litres(i.water.ml)} of ${litres(i.water.goal)} L`, progress: p, done: p >= 1 });
  }
  if (i.habits && i.habits.due > 0) {
    const p = clamp01(i.habits.done / i.habits.due);
    options.push({ id: "habits", title: `Tick all ${i.habits.due} habits`, detail: `${Math.min(i.habits.done, i.habits.due)} of ${i.habits.due} ticked`, progress: p, done: p >= 1 });
  }
  if (i.rings && i.rings.total > 0) {
    const p = clamp01(i.rings.closed / i.rings.total);
    options.push({ id: "rings", title: "Close all three rings", detail: `${i.rings.closed} of ${i.rings.total} closed`, progress: p, done: p >= 1 });
  }
  if (!options.length) return null;
  return options[seedOf(i.day) % options.length]!;
}

import type { TeamDraft } from "./team";

/* ---------- The mystery box ---------- */

export type RewardRarity = "common" | "rare" | "epic";
export type RewardKind = "kit" | "move";

export interface DashReward {
  id: string;
  kind: RewardKind;
  name: string;
  rarity: RewardRarity;
  /** Kit: the picture is /dash/kit-<id>.webp. Move: the clip she plays when tapped. */
  clip?: string;
  line: string;
  /** A monthly drop: in boxes from this month on ("2026-12"). Left out for the first set. */
  drop?: string;
}

export const DASH_REWARDS: DashReward[] = [
  { id: "band", kind: "kit", name: "Cobalt sweatband", rarity: "common", line: "A fresh sweatband. Dash looks sharp." },
  { id: "shades", kind: "kit", name: "Race shades", rarity: "common", line: "Race shades on. Too cool to blink." },
  { id: "cap", kind: "kit", name: "Backwards cap", rarity: "common", line: "Cap on backwards. Dash means business." },
  { id: "chase", kind: "move", name: "The chase", rarity: "common", clip: "chase", line: "New move: tap Dash and she gives chase." },
  { id: "jacket", kind: "kit", name: "Track jacket", rarity: "rare", line: "A rare one: the track jacket. Dash is strutting." },
  { id: "gloves", kind: "kit", name: "Boxing gloves", rarity: "rare", line: "Rare: boxing gloves. Dash is ready to spar." },
  { id: "spin", kind: "move", name: "The spin", rarity: "rare", clip: "spin", line: "Rare move: tap Dash and she spins." },
  { id: "cape", kind: "kit", name: "Champion cape", rarity: "epic", line: "Epic! The champion cape. Dash is unstoppable." },
  { id: "moonwalk", kind: "move", name: "The moonwalk", rarity: "epic", clip: "moonwalk", line: "Epic move: Dash can moonwalk. Tap her." },
  // Winter drop, December 2026.
  { id: "beanie", kind: "kit", name: "Winter beanie", rarity: "common", drop: "2026-12", line: "Winter drop: a bobble beanie. Dash is toasty." },
  { id: "scarf", kind: "kit", name: "Cosy scarf", rarity: "common", drop: "2026-12", line: "Winter drop: a scarf for that long neck." },
  { id: "vest", kind: "kit", name: "Puffer vest", rarity: "rare", drop: "2026-12", line: "Winter drop, rare: the puffer vest. Ready for cold runs." },
];

/** The drops so far, newest first, for "New this month". */
export const DASH_DROPS: { month: string; name: string }[] = [{ month: "2026-12", name: "Winter drop" }];

/** Rewards in boxes this month: the first set plus every drop up to now. */
export const rewardsFor = (month: string): DashReward[] => DASH_REWARDS.filter((r) => !r.drop || r.drop <= month);
export const isNewThisMonth = (r: DashReward, month: string): boolean => r.drop === month;

export const RARITY_NAMES: Record<RewardRarity, string> = { common: "Common", rare: "Rare", epic: "Epic" };
/** Every fifth box is rare or better. */
export const PITY_EVERY = 5;
/** Epic prizes only from this box on, so the best ones take a few weeks to earn. */
export const EPIC_FROM = 15;

const RANK: Record<RewardRarity, number> = { common: 0, rare: 1, epic: 2 };

/**
 * What's in the box. `seed` makes it stable (the same box opens the same way after a reload), `opened` is how many
 * boxes came before, `month` ("2026-12") decides which drops are in. Odds: 70% common, 25% rare, 5% epic; the fifth
 * box is at least rare; epics only from the 15th box. New items come first; a repeat only when nothing new is left
 * that this box may give.
 */
export function openDashBox(seed: string, owned: string[], opened: number, month = "2026-12"): DashReward {
  const boxNo = opened + 1;
  const epicOk = boxNo >= EPIC_FROM;
  const r = seedOf(seed) % 100;
  let rarity: RewardRarity = r < 5 ? "epic" : r < 30 ? "rare" : "common";
  if (rarity === "epic" && !epicOk) rarity = "rare";
  if (boxNo % PITY_EVERY === 0 && rarity === "common") rarity = "rare";
  const pool = rewardsFor(month).filter((x) => epicOk || x.rarity !== "epic");
  const have = new Set(owned);
  const fresh = pool.filter((x) => !have.has(x.id));
  const pickFrom = (list: DashReward[]) => list[seedOf(`${seed}#pick`) % list.length]!;
  const sameFresh = fresh.filter((x) => x.rarity === rarity);
  if (sameFresh.length) return pickFrom(sameFresh);
  if (fresh.length) {
    // Nearest rarity that still has something new, preferring the better one.
    const sorted = [...fresh].sort((a, b) => Math.abs(RANK[a.rarity] - RANK[rarity]) - Math.abs(RANK[b.rarity] - RANK[rarity]) || RANK[b.rarity] - RANK[a.rarity]);
    return pickFrom(sorted.filter((x) => x.rarity === sorted[0]!.rarity));
  }
  const same = pool.filter((x) => x.rarity === rarity);
  return pickFrom(same.length ? same : pool);
}

/* ---------- Sharing with the team ---------- */

/** A box find for the team feed. Only names, never numbers about the body. */
export function boxDraft(r: DashReward, coach = ""): TeamDraft {
  const c = coach.split(" ")[0] || "my coach";
  return { kind: "milestone", title: `Found the ${r.name.toLowerCase()} for Dash`, detail: `${RARITY_NAMES[r.rarity]} · from ${c}'s daily quest` };
}

/** Crossing the line of a coach's challenge. */
export function raceDraft(challenge: string): TeamDraft {
  return { kind: "milestone", title: `Crossed the line: ${challenge}`.slice(0, 80), detail: "Dash ran every step with me" };
}

/** The moves the client has unlocked, as clips for her tap reactions. */
export const unlockedMoves = (owned: string[]): string[] => DASH_REWARDS.filter((x) => x.kind === "move" && owned.includes(x.id)).map((x) => x.clip!);

/** "3 of 9 found". */
export const collectionLine = (owned: string[], month = "2026-12"): string => {
  const all = rewardsFor(month);
  const n = all.filter((x) => owned.includes(x.id)).length;
  return n === all.length ? "Full collection. Dash has it all." : `${n} of ${all.length} found`;
};

/* ---------- The race track on the coach's challenges ---------- */

export interface DashRace {
  /** 0..1 along the track. */
  pct: number;
  /** Where the leader is, 0..1, when someone is ahead. */
  leader: number | null;
  finished: boolean;
  clip: string;
  line: string;
}

export function dashRace(mine: number, goal: number, leaderTotal = 0): DashRace {
  const pct = goal > 0 ? clamp01(mine / goal) : 0;
  const lead = goal > 0 && leaderTotal > mine ? clamp01(leaderTotal / goal) : null;
  if (pct >= 1) return { pct: 1, leader: null, finished: true, clip: "cheer", line: "Over the line! Dash is celebrating with you." };
  if (pct === 0) return { pct, leader: lead, finished: false, clip: "stretch", line: "Dash is on the start line. Your first log sets her off." };
  if (pct >= 0.75) return { pct, leader: lead, finished: false, clip: "run", line: "The finish is in sight. Dash is sprinting." };
  if (pct >= 0.5) return { pct, leader: lead, finished: false, clip: "run", line: `Past half way. ${Math.round(pct * 100)}% of the track.` };
  return { pct, leader: lead, finished: false, clip: "walk", line: `Dash is ${Math.round(pct * 100)}% round the track. Keep feeding her.` };
}
