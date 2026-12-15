import { aisleFor } from "@apex/core";
import { useCallback, useEffect, useState } from "react";

/** The client's shopping list choices, kept on this phone: how many days and people, recipes added, own items, ticks. */
export interface ShopState {
  days: number;
  people: number;
  /** Include the coach's meal plan (on by default when there is one). */
  plan: boolean;
  recipes: { id: string; servings: number }[];
  mine: { key: string; name: string; group: string }[];
  got: string[];
}

const KEY = "apex.shopList";
const OLD_TICKS = "apex.shopTicks";
const EVENT = "apex-shop";
const EMPTY: ShopState = { days: 7, people: 1, plan: true, recipes: [], mine: [], got: [] };

function read(): ShopState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<ShopState>) };
    // Ticks from the first shopping list carry over.
    const ticks = JSON.parse(localStorage.getItem(OLD_TICKS) ?? "[]") as string[];
    return { ...EMPTY, got: Array.isArray(ticks) ? ticks : [] };
  } catch { return EMPTY; }
}

/** The shopping list, shared by every screen that shows or adds to it. */
export function useShopping() {
  const [s, setS] = useState<ShopState>(read);
  useEffect(() => {
    const sync = () => setS(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const update = useCallback((fn: (s: ShopState) => ShopState) => {
    const next = fn(read());
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: this visit only */ }
    setS(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return {
    s,
    update,
    addRecipe: (id: string) => update((x) => ({ ...x, recipes: x.recipes.some((r) => r.id === id) ? x.recipes.map((r) => (r.id === id ? { ...r, servings: Math.min(20, r.servings + 1) } : r)) : [...x.recipes, { id, servings: 1 }] })),
    addMine: (name: string) => {
      const n = name.trim().slice(0, 60);
      if (!n) return;
      update((x) => (x.mine.some((m) => m.name.toLowerCase() === n.toLowerCase()) ? x : { ...x, mine: [...x.mine, { key: `m${Date.now().toString(36)}`, name: n, group: aisleFor(n) }] }));
    },
    toggle: (k: string) => update((x) => ({ ...x, got: x.got.includes(k) ? x.got.filter((g) => g !== k) : [...x.got, k] })),
  };
}
