/* Coach comments on a client's meals (9 Dec 2026). The coach writes a short note on any meal of any day:
   "Great protein here", "Add some veg tonight". The client sees it on that meal. Clients can't write them. */

import type { Meal } from "./lifestyle";

export interface MealNote { id: string; day: string; meal: Meal; body: string; createdAt: string }

export const MEAL_NOTE_MAX = 300;

/** Quick notes the coach can send in one tap. */
export const MEAL_NOTE_QUICK = ["Great plate", "Good protein here", "Add a palm of protein", "More veg next time", "Perfect portion", "Drink some water with this"];

export function mealNoteProblem(body: string): string | null {
  if (!body.trim()) return "Write a few words.";
  if (body.trim().length > MEAL_NOTE_MAX) return `Keep it under ${MEAL_NOTE_MAX} characters.`;
  return null;
}

/** The notes on one meal, oldest first. */
export const notesOn = (notes: MealNote[], day: string, meal: Meal): MealNote[] =>
  notes.filter((n) => n.day === day && n.meal === meal).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export interface MealNoteRow { id: string; client_id: string; day: string; meal: Meal; body: string; created_at: string }
export const toMealNoteRow = (n: MealNote, clientId: string): MealNoteRow => ({ id: n.id, client_id: clientId, day: n.day, meal: n.meal, body: n.body.trim().slice(0, MEAL_NOTE_MAX), created_at: n.createdAt });
export const fromMealNoteRow = (r: MealNoteRow): MealNote => ({ id: r.id, day: r.day, meal: r.meal, body: r.body, createdAt: r.created_at });
