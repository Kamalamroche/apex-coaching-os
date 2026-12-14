/* Reply drafts: one tap in Messages writes a first draft of the coach's answer to the client's latest message.
   Rule-based (no paid AI): it reads what the message is about (pain, a missed week, a personal best, food,
   a question, thanks), adds the client's real week, and prefers one of the coach's own saved replies when one
   fits. The coach edits it and presses Send; nothing goes out on its own. The UI labels it "AI suggestion". */

import { fillReply, type SavedReply } from "./chatTools";
import { painMention } from "./twin";

export type ReplyTopic = "pain" | "missed" | "win" | "food" | "question" | "thanks" | "general";

export interface ReplyContext {
  /** The client's latest message (or the last few, joined). */
  message: string;
  firstName: string;
  /** Sessions finished and planned this week. */
  week?: { done: number; planned: number };
  /** The coach's saved replies, so the draft sounds like them. */
  saved?: SavedReply[];
}

export interface ReplyDraft {
  topic: ReplyTopic;
  text: string;
  /** One line on why it was written this way, shown under the draft. */
  why: string;
  /** Set when one of the coach's saved replies was used. */
  savedTitle?: string;
}

const MISSED = /\b(miss(ed|ing)?|skip(ped)?|couldn'?t (make|train|get)|no time|too busy|busy week|ill|sick|poorly|flu|cold|away|holiday|travel(l?ing)?|work (has been|was) (mad|crazy|busy)|fell off)\b/i;
const WIN = /\b(pb|pr|personal best|new best|smashed|nailed|crushed|proud|first time|finally (did|got|hit)|lost \d|down \d+(\.\d+)? ?kg|felt (great|amazing|strong))\b/i;
const FOOD = /\b(food|eat(ing)?|ate|diet|calorie|kcal|macro|protein|carb|fat|snack|meal|hungry|craving|takeaway|alcohol|drink(ing)?|supplement)\b/i;
const SORE = /\b(sore|aching|aches?|achy|stiff)\b/i;
const THANKS = /\b(thanks|thank you|cheers|ta|appreciate)\b/i;

export function replyTopic(message: string): ReplyTopic {
  const m = message.trim();
  if (!m) return "general";
  if (painMention([m]) || SORE.test(m)) return "pain";
  if (MISSED.test(m)) return "missed";
  if (WIN.test(m)) return "win";
  if (FOOD.test(m)) return "food";
  if (m.includes("?")) return "question";
  if (THANKS.test(m)) return "thanks";
  return "general";
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);

/** The saved reply that shares the most words (4+ letters) with the message, if any share at least two. */
export function matchSavedReply(message: string, saved: SavedReply[]): SavedReply | null {
  const w = words(message);
  let best: { r: SavedReply; score: number } | null = null;
  for (const r of saved) {
    const rw = words(`${r.title} ${r.body}`);
    let score = 0;
    for (const x of rw) if (w.has(x)) score += 1;
    if (score >= 2 && (!best || score > best.score)) best = { r, score };
  }
  return best?.r ?? null;
}

function weekLine(week: ReplyContext["week"]): string {
  if (!week || week.planned <= 0) return "";
  if (week.done >= week.planned) return ` You've done all ${week.planned} sessions this week, which is brilliant.`;
  if (week.done > 0) return ` You've done ${week.done} of ${week.planned} sessions this week.`;
  return "";
}

export function draftReply(ctx: ReplyContext): ReplyDraft {
  const first = ctx.firstName.trim().split(/\s+/)[0] || "there";
  const topic = replyTopic(ctx.message);
  const saved = ctx.saved?.length ? matchSavedReply(ctx.message, ctx.saved) : null;
  if (saved) return { topic, text: fillReply(saved.body, first), why: `Your saved reply “${saved.title}” fits this message.`, savedTitle: saved.title };
  const week = weekLine(ctx.week);
  switch (topic) {
    case "pain": {
      const what = painMention([ctx.message]) ?? (SORE.exec(ctx.message) ? ctx.message.trim().slice(0, 90) : null);
      return { topic, why: `${first} mentioned pain${what ? `: “${what}”` : ""}.`, text: `Thanks for telling me, ${first}. Don't train through it. Where exactly is it, how bad out of 10, and which moves set it off? I'll change anything in your plan that makes it worse before your next session.` };
    }
    case "missed":
      return { topic, why: `${first} says the week got away from them.`, text: `No problem, ${first}, it happens to everyone. Let's not try to catch up, just pick up from your next session. If time is tight this week, tell me and I'll give you a shorter version.` };
    case "win":
      return { topic, why: `${first} shared a win.`, text: `That's brilliant, ${first}! Well earned.${week} Keep it going and we'll build on it next week.` };
    case "food":
      return { topic, why: `${first} asked about food.`, text: `Good question, ${first}. I'll look at your food log today and come back to you with a simple change you can make this week.` };
    case "question":
      return { topic, why: `${first} asked a question.`, text: `Good question, ${first}. ` };
    case "thanks":
      return { topic, why: `${first} said thanks.`, text: `Any time, ${first}.${week} Keep it up!` };
    default:
      return { topic, why: week ? `Based on ${first}'s week.` : `A friendly reply to ${first}.`, text: `Thanks, ${first}.${week || " Good to hear from you."}` };
  }
}
