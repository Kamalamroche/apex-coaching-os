import { HOW_TO_CORE } from "./core";
import { HOW_TO_MOBILITY } from "./mobility";
import { HOW_TO_POWER } from "./power";
import { HOW_TO_STRENGTH } from "./strength";
import { howToDetails, type HowTo } from "./types";
import { HOW_TO_YOGA } from "./yoga";

/** How-to for every sheet movement that arrived without one (30 Dec 2026), keyed by exercise id. */
export const EXERCISE_HOW_TO: Record<number, HowTo> = howToDetails({ ...HOW_TO_STRENGTH, ...HOW_TO_POWER, ...HOW_TO_MOBILITY, ...HOW_TO_CORE, ...HOW_TO_YOGA });
