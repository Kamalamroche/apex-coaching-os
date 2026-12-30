import {
  FOODS, MAX_PLAN_DAYS, MAX_RECIPE_STEPS, MEALS, RECIPES, dietMisses, dietWarning, filterRecipes, notesClash, newCoachRecipe, recipeProblem, fitsWhatsLeft, mealLogged, mealTotals, newPlanDay, planDayTotals, planItemFromFood, planItemFromRecipe, recipeById, recipeMacros, recipePhoto, sampleMealPlan, searchFoods, shoppingList, fridgeFoods, planDayFor, recipesFromFridge, workoutFuel, EATING_OUT, formatPence, isBudget, planCost, recipeCost, recipeOfTheDay, searchRecipes, generateMealPlan, swapMeal, dayFit, type DayFit,
  type FoodEntry, type Meal, type MealPlan, type NutritionTargets, type PlanItem, type Recipe, type RecipeTag,
} from "@apex/core";
import { PlateTotal } from "./FoodScanParts";
import { Icons, Label, Sheet } from "@apex/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { recipePhotoFromFile, useCoachRecipes } from "../data/coachRecipes";

const TAGS: RecipeTag[] = ["High protein", "Under 15 min", "Vegetarian", "Vegan", "Gluten free", "Dairy free", "Batch cook"];
const MEAL_TONE: Record<Meal, string> = { breakfast: "var(--viz-2)", lunch: "var(--viz-1)", dinner: "var(--act)", snack: "var(--viz-3)" };
const mealLabel = (m: Meal) => MEALS.find((x) => x.key === m)?.label ?? m;
const r0 = (v: number) => Math.round(v);

/* ---------- Recipes ---------- */

/** The client's favourite recipes, kept on this device. Every screen using the hook stays in step. */
const FAV_KEY = "apex.favRecipes";
const FAV_EVENT = "apex-fav-recipes";
function readFavs(): string[] {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}
export function useFavouriteRecipes(): { favs: string[]; isFav: (id: string) => boolean; toggle: (id: string) => void } {
  const [favs, setFavs] = useState<string[]>(readFavs);
  useEffect(() => {
    const sync = () => setFavs(readFavs());
    window.addEventListener(FAV_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(FAV_EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const toggle = (id: string) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs];
    setFavs(next);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* this visit only */ }
    window.dispatchEvent(new Event(FAV_EVENT));
  };
  return { favs, isFav: (id) => favs.includes(id), toggle };
}

/** The recipe's photo, or a plain tile with the meal colour when a coach recipe has none. */
export function RecipeImg({ r, small = false, className }: { r: Recipe; small?: boolean; className?: string }) {
  const src = recipePhoto(r, small);
  return src
    ? <img className={className} src={src} alt="" loading={small ? "lazy" : undefined} decoding="async" />
    : <span className={`rcp-noimg ${className ?? ""}`} aria-hidden="true"><Icons.food width={small ? 22 : 30} height={small ? 22 : 30} /></span>;
}

export function RecipeCard({ r, onOpen, fav = false }: { r: Recipe; onOpen: (r: Recipe) => void; fav?: boolean }) {
  const m = recipeMacros(r);
  const cost = recipeCost(r);
  return (
    <button type="button" className="rcp-card" style={{ ["--tone" as string]: MEAL_TONE[r.meal] }} onClick={() => onOpen(r)}>
      <span className="rcp-photo"><RecipeImg r={r} small /><span className="rcp-time tiny"><Icons.clock width={12} height={12} /> {r.minutes} min</span>{fav && <span className="rcp-fav-dot" aria-label="Favourite"><Icons.heart width={13} height={13} /></span>}</span>
      <span className="rcp-body">
        <span className="tiny caps rcp-meal">{mealLabel(r.meal)}{r.byCoach && <span className="rcp-mine"> · Your coach</span>}</span>
        <b className="rcp-name">{r.name}</b>
        <span className="rcp-nums"><span><b className="num">{m.kcal}</b> kcal</span><span><b className="num">{m.proteinG}</b> g protein</span></span>
        {cost !== null && <span className="rcp-cost tiny">About {formatPence(cost)} a serving</span>}
      </span>
    </button>
  );
}

/** One tile of the recipe gallery: a big photo, the name and the two numbers that matter. The heart saves it. */
function GalleryCard({ r, onOpen, fav, onFav, i }: { r: Recipe; onOpen: (r: Recipe) => void; fav: boolean; onFav: () => void; i: number }) {
  const m = recipeMacros(r);
  return (
    <div className="rg-card" style={{ ["--tone" as string]: MEAL_TONE[r.meal], ["--i" as string]: Math.min(i, 11) }}>
      <button type="button" className="rg-open" onClick={() => onOpen(r)} aria-label={`${r.name}, ${m.kcal} kcal, ${m.proteinG} g protein, ${r.minutes} minutes`}>
        <span className="rg-photo"><RecipeImg r={r} small /></span>
        <span className="rg-body">
          <b className="rg-name">{r.name}</b>
          <span className="rg-nums tiny"><span className="num">{m.kcal} kcal</span><i /><span className="num">{m.proteinG} g protein</span></span>
          <span className="rg-meta tiny"><Icons.clock width={11} height={11} />{r.minutes} min{r.byCoach ? " · Your coach" : ""}</span>
        </span>
      </button>
      <button type="button" className={`rg-heart${fav ? " on" : ""}`} aria-pressed={fav} aria-label={fav ? `Remove ${r.name} from favourites` : `Save ${r.name} to favourites`} onClick={onFav}><Icons.heart width={15} height={15} /></button>
    </div>
  );
}

/** The recipe gallery: today's pick, search, quick helpers, filters and a two-column grid of photos. */
export function RecipeShelf({ onOpen, diet = [], foodNotes = "", featureMeal, seed = new Date().getDate() }: { onOpen: (r: Recipe) => void; diet?: readonly RecipeTag[]; foodNotes?: string; featureMeal?: Meal; seed?: number }) {
  const [fridge, setFridge] = useState(false);
  const [tags, setTags] = useState<RecipeTag[]>(() => [...diet]);
  const matched = diet.length > 0 && diet.every((t) => tags.includes(t));
  const [meal, setMeal] = useState<Meal | null>(null);
  const [q, setQ] = useState("");
  const { recipes: coach } = useCoachRecipes();
  const { favs, toggle } = useFavouriteRecipes();
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [budget, setBudget] = useState(false);
  const [eatOut, setEatOut] = useState(false);
  const list = searchRecipes(filterRecipes(tags, meal ?? undefined, coach), q).filter((r) => (!onlyFavs || favs.includes(r.id)) && (!budget || isBudget(r)));
  // Today's pick: one recipe for the coming meal that fits the client's diet, until they start filtering.
  const pick = featureMeal && !q && !meal && !onlyFavs && !budget ? recipeOfTheDay(filterRecipes([...diet], undefined, coach), featureMeal, seed) : null;
  const pm = pick ? recipeMacros(pick) : null;
  return (
    <section className="rg">
      {pick && pm && (
        <button type="button" className="rg-pick" onClick={() => onOpen(pick)} aria-label={`Pick for ${mealLabel(pick.meal).toLowerCase()}: ${pick.name}`}>
          <RecipeImg r={pick} className="rg-pick-img" />
          <span className="rg-pick-text">
            <span className="tiny caps">Pick for {mealLabel(pick.meal).toLowerCase()}</span>
            <b>{pick.name}</b>
            <span className="tiny num">{pm.kcal} kcal · {pm.proteinG} g protein · {pick.minutes} min</span>
          </span>
        </button>
      )}
      <label className="rg-search">
        <Icons.search width={17} height={17} />
        <input type="search" placeholder="Search recipes or ingredients" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search recipes" />
        {q && <button type="button" className="iconbtn" aria-label="Clear search" onClick={() => setQ("")}><Icons.close width={14} height={14} /></button>}
      </label>
      <div className="rg-helpers">
        <button type="button" className="rg-helper" onClick={() => setFridge(true)}>
          <span className="fridge-ic"><Icons.fridge width={18} height={18} /></span>
          <span><b>What's in my fridge?</b><span className="tiny">Cook from what you have</span></span>
        </button>
        <button type="button" className="rg-helper" onClick={() => setEatOut(true)}>
          <span className="fridge-ic"><Icons.food width={18} height={18} /></span>
          <span><b>Eating out?</b><span className="tiny">Pub, Indian, Italian…</span></span>
        </button>
      </div>
      {eatOut && <EatingOutSheet onClose={() => setEatOut(false)} />}
      {fridge && <FridgeSheet coach={coach} diet={diet} notes={foodNotes} onClose={() => setFridge(false)} onOpen={(r) => { setFridge(false); onOpen(r); }} />}
      <div className="seg rcp-meals" role="radiogroup" aria-label="Meal">
        {[null, ...MEALS.map((m) => m.key)].map((k) => <button key={k ?? "all"} type="button" role="radio" aria-checked={meal === k} className={meal === k ? "on" : ""} onClick={() => setMeal(k)}>{k ? mealLabel(k) : "All"}</button>)}
      </div>
      <div className="chips rcp-tags" role="group" aria-label="Filter recipes">
        {favs.length > 0 && <button className={`chip ${onlyFavs ? "on" : ""}`} aria-pressed={onlyFavs} onClick={() => setOnlyFavs(!onlyFavs)}><Icons.heart width={13} height={13} /> Favourites ({favs.length})</button>}
        <button className={`chip ${budget ? "on" : ""}`} aria-pressed={budget} onClick={() => setBudget(!budget)}>Under £2</button>
        {TAGS.map((t) => <button key={t} className={`chip ${tags.includes(t) ? "on" : ""}`} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>)}
      </div>
      {matched && <div className="tiny rcp-diet">Matched to your diet: {diet.join(", ").toLowerCase()}. Tap a filter to change it.</div>}
      <div className="sect rg-count"><span className="tiny">{list.length} of {RECIPES.length + coach.length} recipes</span></div>
      {list.length ? (
        <div className="rg-grid" key={`${meal}-${tags.join()}-${onlyFavs}-${budget}`}>{list.map((r, i) => <GalleryCard key={r.id} r={r} i={i} onOpen={onOpen} fav={favs.includes(r.id)} onFav={() => toggle(r.id)} />)}</div>
      ) : <div className="card small">{q ? `No recipe has “${q}”. Try one word, like chicken or oats.` : "No recipe has all of those. Take a filter off."}</div>}
    </section>
  );
}

export function RecipeSheet({ r, onClose, action, foodNotes = "", canFavourite = false, onAddToList }: { r: Recipe; onClose: () => void; action?: { label: string; run: () => void }; foodNotes?: string; canFavourite?: boolean; onAddToList?: () => void }) {
  const [listed, setListed] = useState(false);
  const m = recipeMacros(r);
  const { isFav, toggle } = useFavouriteRecipes();
  const fav = isFav(r.id);
  const clash = notesClash(r, foodNotes);
  return (
    <Sheet label={r.name} onClose={onClose}>
      <div className="stack rcp-sheet" style={{ gap: 14 }}>
        <div className="rcp-hero" style={{ ["--tone" as string]: MEAL_TONE[r.meal] }}>
          <RecipeImg r={r} className="rcp-hero-img" />
          <span className="tiny caps">{mealLabel(r.meal)} · {r.minutes} min · 1 serving{recipeCost(r) !== null ? ` · about ${formatPence(recipeCost(r)!)}` : ""}{r.byCoach ? " · Your coach's recipe" : ""}</span>
          <div className="rcp-title-row">
            <h2 className="h1" style={{ margin: 0 }}>{r.name}</h2>
            {canFavourite && <button type="button" className={`iconbtn rcp-fav${fav ? " on" : ""}`} aria-pressed={fav} aria-label={fav ? "Remove from favourites" : "Save to favourites"} onClick={() => toggle(r.id)}><Icons.heart width={18} height={18} /></button>}
          </div>
          {clash.length > 0 && <div className="plan-diet small allergy"><Icons.info width={15} height={15} /><span>This has <b>{clash.join(", ")}</b> in it, and you told your coach about {clash.length === 1 ? "it" : "them"}. Check the ingredients.</span></div>}
          <div className="rcp-macros">
            <div><b className="num">{m.kcal}</b><span className="tiny">kcal</span></div>
            <div><b className="num">{m.proteinG}</b><span className="tiny">Protein g</span></div>
            <div><b className="num">{m.carbsG}</b><span className="tiny">Carbs g</span></div>
            <div><b className="num">{m.fatG}</b><span className="tiny">Fat g</span></div>
          </div>
        </div>
        <div className="chips">{r.tags.map((t) => <span key={t} className="chip" style={{ cursor: "default" }}>{t}</span>)}</div>
        <div>
          <h3 className="h3">Ingredients</h3>
          <ul className="rcp-ing">
            {r.ingredients.map((i) => {
              const f = FOODS.find((x) => x.id === i.foodId);
              return f ? <li key={i.foodId}><span>{f.name}</span><span className="num tiny">{i.factor === 1 ? "" : `× ${i.factor}`}</span></li> : null;
            })}
          </ul>
        </div>
        <div>
          <h3 className="h3">Method</h3>
          <ol className="rcp-steps">{r.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
        </div>
        {onAddToList && <button className="btn sec block" disabled={listed} onClick={() => { onAddToList(); setListed(true); }}><Icons.basket width={16} height={16} /> {listed ? "On your shopping list" : "Add ingredients to shopping list"}</button>}
        {action && <button className="btn act block" onClick={() => { action.run(); onClose(); }}>{action.label}</button>}
      </div>
    </Sheet>
  );
}

/* ---------- Shopping list ---------- */

const SHOP_KEY = "apex.shopTicks";
function readTicks(): string[] {
  try { return JSON.parse(localStorage.getItem(SHOP_KEY) ?? "[]") as string[]; } catch { return []; }
}

export function ShoppingSheet({ plan, onClose, recipes = [] }: { plan: MealPlan; onClose: () => void; recipes?: Recipe[] }) {
  const [days, setDays] = useState(7);
  const [ticks, setTicks] = useState<string[]>(readTicks);
  const list = shoppingList(plan, days, recipes);
  const toggle = (k: string) => {
    const next = ticks.includes(k) ? ticks.filter((x) => x !== k) : [...ticks, k];
    setTicks(next);
    try { localStorage.setItem(SHOP_KEY, JSON.stringify(next)); } catch { /* fine */ }
  };
  const groups = [...new Set(list.map((l) => l.group))];
  const done = list.filter((l) => ticks.includes(l.key)).length;
  const cost = planCost(plan, days, recipes);
  return (
    <Sheet label="Shopping list" onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">Shopping list</h2><span className="tiny num">{done} of {list.length}</span></div>
        <div className="seg" role="radiogroup" aria-label="How many days">
          {[3, 7].map((d) => <button key={d} type="button" role="radio" aria-checked={days === d} className={days === d ? "on" : ""} onClick={() => setDays(d)}>{d} days</button>)}
        </div>
        {cost.pence > 0 && <div className="shop-cost"><span className="tiny">Estimated cost</span><b className="num">{formatPence(cost.pence)}</b><span className="tiny">about {formatPence(cost.pence / days)} a day{cost.unpriced ? `, ${cost.unpriced} item${cost.unpriced === 1 ? "" : "s"} not priced` : ""}. Supermarket own-brand prices, so yours may differ.</span></div>}
        {groups.map((g) => (
          <div key={g}>
            <div className="tiny caps" style={{ margin: "6px 0" }}>{g}</div>
            <div className="card flat list">
              {list.filter((l) => l.group === g).map((l) => (
                <label key={l.key} className={`li shop-li${ticks.includes(l.key) ? " got" : ""}`}>
                  <input type="checkbox" checked={ticks.includes(l.key)} onChange={() => toggle(l.key)} />
                  <span className="grow">{l.name}</span><span className="num small">{l.amount}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {done > 0 && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => { setTicks([]); try { localStorage.removeItem(SHOP_KEY); } catch { /* fine */ } }}>Untick everything</button>}
      </div>
    </Sheet>
  );
}

/* ---------- Client: today's plan ---------- */

export function ClientPlan({ plan, food, day, coachName, onLog, training = null, onShop }: { plan: MealPlan; food: FoodEntry[]; day: string; coachName: string; onLog: (meal: Meal, items: PlanItem[]) => void; training?: boolean | null; /** Open the shopping list tab instead of the sheet. */ onShop?: () => void }) {
  // Opens on "Training day" when there's a workout that day, "Rest day" when not (if the coach named the days that way).
  const [dayId, setDayId] = useState(planDayFor(plan, training)?.id ?? plan.days[0]?.id ?? "");
  const [shop, setShop] = useState(false);
  const [open, setOpen] = useState<Recipe | null>(null);
  const { recipes: coach } = useCoachRecipes();
  const d = plan.days.find((x) => x.id === dayId) ?? plan.days[0];
  if (!d) return null;
  const total = planDayTotals(d);
  return (
    <section className="pm stack">
      <div className="pm-top">
        {plan.days.length > 1 ? (
          <div className="chips hm-seg sm" role="tablist" aria-label="Plan day">
            {plan.days.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === d.id} className={`chip${x.id === d.id ? " on" : ""}`} onClick={() => setDayId(x.id)}>{x.name}</button>)}
          </div>
        ) : <span className="h3">{d.name}</span>}
        <Label kind="dec">Coach decision</Label>
      </div>
      <PlateTotal total={{ kcal: r0(total.kcal), proteinG: r0(total.proteinG), carbsG: r0(total.carbsG), fatG: r0(total.fatG) }} />
      {MEALS.map((m) => {
        const items = d.meals[m.key];
        if (!items.length) return null;
        const logged = mealLogged(food, day, m.key, items);
        return (
          <article key={m.key} className={`pm-meal${logged ? " done" : ""}`}>
            <div className="pm-head">
              <img className="pm-meal-img" src={`/meals/${m.key}.webp`} alt="" aria-hidden="true" loading="lazy" />
              <div className="grow"><h3 className="h3">{m.label}</h3><span className="tiny num">{r0(mealTotals(items).kcal)} kcal · P {r0(mealTotals(items).proteinG)} g</span></div>
              {logged && <span className="pm-done" aria-label="Logged"><Icons.check width={15} height={15} /></span>}
            </div>
            <div className="pm-items">
              {items.map((i) => {
                const r = i.recipeId ? recipeById(i.recipeId, coach) : undefined;
                return r
                  ? <button key={i.id} type="button" className="pm-item" onClick={() => setOpen(r)}><RecipeImg r={r} small className="pm-thumb" /><span className="grow"><b>{i.name}</b><span className="tiny num">{r0(i.kcal)} kcal · P {r0(i.proteinG)} g</span></span><Icons.forward width={16} height={16} /></button>
                  : <div key={i.id} className="pm-item plain"><span className="pm-dot" aria-hidden="true" /><span className="grow"><b>{i.name}</b><span className="tiny num">{r0(i.kcal)} kcal</span></span></div>;
              })}
            </div>
            <button className={`pm-log${logged ? " is-logged" : ""}`} disabled={logged} onClick={() => onLog(m.key, items)}>
              <Icons.check width={15} height={15} /> {logged ? "Logged" : "Ate as planned"}
            </button>
          </article>
        );
      })}
      {plan.note && <div className="pm-note"><span className="pm-note-ic" aria-hidden="true"><Icons.chat width={15} height={15} /></span><span className="small"><b>{coachName}</b>{plan.note}</span></div>}
      <button className="pm-shop" onClick={() => (onShop ? onShop() : setShop(true))}><Icons.basket width={17} height={17} /> Shopping list for this plan<Icons.forward width={16} height={16} /></button>
      {shop && <ShoppingSheet plan={plan} recipes={coach} onClose={() => setShop(false)} />}
      {open && <RecipeSheet r={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

/* ---------- Coach: write the plan ---------- */

type Hit = { kind: "recipe"; r: Recipe } | { kind: "food"; f: (typeof FOODS)[number] };

export function CoachPlanEditor({ plan, targets, name, onSave, diet = [], foodNotes = "" }: { plan: MealPlan | null; targets: NutritionTargets | null; name: string; onSave: (p: MealPlan | null) => void; diet?: readonly RecipeTag[]; foodNotes?: string }) {
  const [draft, setDraft] = useState<MealPlan | null>(plan);
  const [dayId, setDayId] = useState(plan?.days[0]?.id ?? "");
  const [adding, setAdding] = useState<Meal | null>(null);
  const [q, setQ] = useState("");
  const [amount, setAmount] = useState(1);
  const [library, setLibrary] = useState(false);
  const { recipes: coach, api: recipeApi, reload } = useCoachRecipes();
  /** Set while the draft is a plan APEX built: its seed and number of days, for "Try another". */
  const [built, setBuilt] = useState<{ seed: number; days: number; gaps: number } | null>(null);
  const [buildDays, setBuildDays] = useState(2);
  const changed = JSON.stringify(draft) !== JSON.stringify(plan);
  const librarySheet = library && recipeApi ? <CoachRecipesSheet recipes={coach} api={recipeApi} onChanged={reload} onClose={() => setLibrary(false)} /> : null;
  const dietNote = diet.length || foodNotes.trim() ? (
    <div className="plan-diet small">
      <Icons.info width={15} height={15} />
      <span>From {name}'s questionnaire: {diet.length ? <b>{diet.join(", ")}</b> : null}{diet.length && foodNotes.trim() ? ". " : null}{foodNotes.trim() ? <>Avoids: {foodNotes.trim()}</> : null}</span>
    </div>
  ) : null;
  const misfit = (r: Recipe) => dietMisses(r, diet).length + 2 * notesClash(r, foodNotes).length;
  const fitsFirst = (a: Recipe, b: Recipe) => misfit(a) - misfit(b);
  /** Allergy notes first (they matter most), then diet. */
  const warnFor = (r: Recipe): { text: string; allergy: boolean } | null => {
    const c = notesClash(r, foodNotes);
    if (c.length) return { text: `Contains ${c.join(", ")}`, allergy: true };
    const w = dietWarning(r, diet);
    return w ? { text: w, allergy: false } : null;
  };
  const warnTag = (r: Recipe) => { const w = warnFor(r); return w ? <span className={`plan-warn tiny${w.allergy ? " allergy" : ""}`}> · {w.text}</span> : null; };
  /** Targets for a plan day: the rest-day ones on a day called "Rest day", when the coach set them. */
  const targetFor = (day: { name: string }) => (targets ? (targets.restDay && /rest/i.test(day.name) ? targets.restDay : targets) : null);
  const build = (seed: number, days = buildDays) => {
    if (!targets) return;
    const g = generateMealPlan({ targets, restDay: targets.restDay ?? null, diet, notes: foodNotes, days, coach, seed });
    setDraft({ ...g.plan, note: draft?.note ?? "" });
    setDayId(g.plan.days[0]!.id);
    setAdding(null);
    setBuilt({ seed, days, gaps: g.gaps.length });
  };
  const builder = (
    <div className="plan-gen stack" style={{ gap: 8 }}>
      <div className="sect" style={{ marginBottom: 0 }}><span className="h3"><Icons.spark width={15} height={15} style={{ verticalAlign: -2, color: "var(--ai)" }} /> Build it for me</span><Label kind="ai">AI suggestion</Label></div>
      {targets ? <>
        <div className="small">APEX fills each day from the recipes to hit {targets.kcal.toLocaleString("en-GB")} kcal and {targets.proteinG} g protein{targets.restDay ? ` (${targets.restDay.kcal.toLocaleString("en-GB")} kcal on rest days)` : ""}, inside {name}'s diet and notes. You check and swap before it's sent.</div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div className="chips" role="group" aria-label="Plan days">{[2, 3, 4].map((n) => <button key={n} type="button" className={`chip ${buildDays === n ? "on" : ""}`} aria-pressed={buildDays === n} onClick={() => setBuildDays(n)}>{n} days</button>)}</div>
          <button className="btn act sm" onClick={() => build(Date.now() % 100000)}><Icons.spark width={14} height={14} /> Build plan</button>
        </div>
      </> : <div className="small">Set {name}'s calorie and protein targets above first, then APEX can build the plan around them.</div>}
    </div>
  );

  if (!draft) {
    return (
      <section className="card stack">
        <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Meal plan</h3><Label kind="dec">Coach decision</Label></div>
        <div className="small">Give {name} a plan to follow: they tick meals off in one tap and get a shopping list.</div>
        {dietNote}
        {builder}
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn act" onClick={() => { const p = sampleMealPlan(); setDraft(p); setDayId(p.days[0]!.id); }}>Start from APEX starter plan</button>
          <button className="btn" onClick={() => { const d = newPlanDay(0); setDraft({ days: [d], note: "", updatedAt: new Date().toISOString() }); setDayId(d.id); }}>Blank plan</button>
        </div>
        {recipeApi && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setLibrary(true)}>My recipes ({coach.length})</button>}
        {librarySheet}
      </section>
    );
  }

  const d = draft.days.find((x) => x.id === dayId) ?? draft.days[0]!;
  const total = planDayTotals(d);
  const setDay = (meals: typeof d.meals, nameText = d.name) => setDraft({ ...draft, days: draft.days.map((x) => (x.id === d.id ? { ...x, meals, name: nameText } : x)) });
  const ql = q.trim().toLowerCase();
  const hits: Hit[] = ql
    ? [...[...coach, ...RECIPES].filter((r) => r.name.toLowerCase().includes(ql) || r.tags.some((t) => t.toLowerCase().includes(ql))).sort((a, b) => fitsFirst(a, b) || Number(b.meal === adding) - Number(a.meal === adding)).slice(0, 4).map((r) => ({ kind: "recipe" as const, r })), ...searchFoods(FOODS, q, 6).map((f) => ({ kind: "food" as const, f }))]
    : adding ? filterRecipes([], adding, coach).sort(fitsFirst).map((r) => ({ kind: "recipe" as const, r })) : [];
  const add = (h: Hit) => {
    if (!adding) return;
    const item = h.kind === "recipe" ? planItemFromRecipe(h.r, amount) : planItemFromFood(h.f, amount);
    setDay({ ...d.meals, [adding]: [...d.meals[adding], item] });
    setQ(""); setAmount(1);
  };
  const diff = (v: number, t?: number) => <><b>{r0(v).toLocaleString("en-GB")}</b>{t ? <span className="of"> / {t.toLocaleString("en-GB")}</span> : null}</>;

  return (
    <section className="card stack">
      <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Meal plan</h3><Label kind="dec">Coach decision</Label></div>
      {dietNote}
      {recipeApi && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setLibrary(true)}>My recipes ({coach.length})</button>}
      {librarySheet}
      <div className="chips" role="tablist" aria-label="Plan days">
        {draft.days.map((x) => <button key={x.id} role="tab" aria-selected={x.id === d.id} className={`chip ${x.id === d.id ? "on" : ""}`} onClick={() => { setDayId(x.id); setAdding(null); }}>{x.name}</button>)}
        {draft.days.length < MAX_PLAN_DAYS && <button className="chip" onClick={() => { const nd = newPlanDay(draft.days.length); setDraft({ ...draft, days: [...draft.days, nd] }); setDayId(nd.id); }}><Icons.plus width={13} height={13} /> Day</button>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <input id="plan-day-name" className="field" style={{ flex: 1 }} maxLength={40} value={d.name} aria-label="Day name" onChange={(e) => setDay(d.meals, e.target.value)} />
        {draft.days.length > 1 && <button className="iconbtn" aria-label={`Remove ${d.name}`} onClick={() => { const days = draft.days.filter((x) => x.id !== d.id); setDraft({ ...draft, days }); setDayId(days[0]!.id); }}><Icons.trash width={16} height={16} /></button>}
      </div>
      <div className={`plan-total tiny${targets && Math.abs(total.kcal - targets.kcal) > targets.kcal * 0.1 ? " off" : ""}`}>
        <span>{diff(total.kcal, targets?.kcal)} kcal</span><span>P {diff(total.proteinG, targets?.proteinG)}</span><span>C {diff(total.carbsG, targets?.carbsG)}</span><span>F {diff(total.fatG, targets?.fatG)}</span>
      </div>
      {built && <BuiltNote fits={draft.days.flatMap((x) => { const t = targetFor(x); return t ? [{ ...dayFit(x, t), name: x.name }] : []; })} gaps={built.gaps} onAgain={() => build(built.seed + 7, built.days)} onClear={() => setBuilt(null)} />}
      {!built && targets && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => { if (!changed && !plan || confirm("Replace this plan with one APEX builds?")) build(Date.now() % 100000); }}><Icons.spark width={13} height={13} style={{ verticalAlign: -2 }} /> Build a new plan for me</button>}
      {MEALS.map((m) => (
        <div key={m.key} className="plan-meal" style={{ ["--tone" as string]: MEAL_TONE[m.key] }}>
          <div className="plan-meal-head"><span className="tiny caps">{m.label}</span><span className="tiny num">{r0(mealTotals(d.meals[m.key]).kcal)} kcal</span>
            {targetFor(d) && d.meals[m.key].some((i) => i.recipeId) && <button className="plan-swap tiny" aria-label={`Swap ${m.label.toLowerCase()} for another recipe`} onClick={() => { const t = targetFor(d)!; const next = swapMeal(d, m.key, t, { diet, notes: foodNotes, coach }); if (next) setDraft({ ...draft, days: draft.days.map((x) => (x.id === d.id ? next : x)) }); }}><Icons.swap width={13} height={13} /> Swap</button>}
          </div>
          {d.meals[m.key].map((i) => {
            const rec = i.recipeId ? recipeById(i.recipeId, coach) : undefined;
            return (
            <div key={i.id} className="plan-item row" style={{ gap: 6 }}>
              <span className="grow">{i.name}{rec && warnTag(rec)}</span><span className="tiny num">{r0(i.kcal)}</span>
              <button className="iconbtn" aria-label={`Remove ${i.name}`} onClick={() => setDay({ ...d.meals, [m.key]: d.meals[m.key].filter((x) => x.id !== i.id) })}><Icons.close width={14} height={14} /></button>
            </div>
            );
          })}
          {adding === m.key ? (
            <div className="stack plan-add" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 6 }}>
                <input id="plan-search" className="field" style={{ flex: 1 }} autoFocus placeholder="Recipe or food" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="nut-step" role="group" aria-label="Amount">
                  <button type="button" aria-label="Less" onClick={() => setAmount(Math.max(0.5, amount - 0.5))}>−</button><b className="num">{amount}</b><button type="button" aria-label="More" onClick={() => setAmount(Math.min(10, amount + 0.5))}>+</button>
                </div>
              </div>
              <div className="card flat list">
                {hits.length ? hits.map((h) => {
                  const label = h.kind === "recipe" ? h.r.name : h.f.name;
                  const kcal = h.kind === "recipe" ? recipeMacros(h.r).kcal : h.f.kcal;
                  return (
                    <button key={h.kind === "recipe" ? h.r.id : `f${h.f.id}`} type="button" className="li plan-hit" onClick={() => add(h)}>
                      <span className="grow" style={{ textAlign: "left" }}>{label}{h.kind === "recipe" && <span className="tiny"> · Recipe</span>}{h.kind === "recipe" && warnTag(h.r)}</span><span className="tiny num">{r0(kcal * amount)} kcal</span><Icons.plus width={15} height={15} />
                    </button>
                  );
                }) : <div className="li small">Nothing matches. Try another word.</div>}
              </div>
              <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => { setAdding(null); setQ(""); }}>Done</button>
            </div>
          ) : <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => { setAdding(m.key); setQ(""); setAmount(1); }}>+ Add to {m.label.toLowerCase()}</button>}
        </div>
      ))}
      <input id="plan-note" className="field" maxLength={500} placeholder={`A note for ${name}, e.g. swap any dinner for a recipe you like`} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
      <button className="btn act block" disabled={!changed} onClick={() => onSave({ ...draft, updatedAt: new Date().toISOString() })}>{plan ? "Save plan" : `Send plan to ${name}`}</button>
      {plan && <button className="link" style={{ alignSelf: "flex-start", color: "var(--crit)" }} onClick={() => { if (confirm(`Remove ${name}'s meal plan?`)) { onSave(null); setDraft(null); } }}>Remove plan</button>}
      {!plan && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setDraft(null)}>Cancel</button>}
    </section>
  );
}

/** Under a plan APEX built: how close each day is, and "Try another". */
function BuiltNote({ fits, gaps, onAgain, onClear }: { fits: (DayFit & { name: string })[]; gaps: number; onAgain: () => void; onClear: () => void }) {
  return (
    <div className="plan-built">
      <div className="row" style={{ gap: 8, alignItems: "center" }}><Label kind="ai">AI suggestion</Label><span className="tiny grow">Built from the recipes. Check it, swap any meal, then send.</span></div>
      <div className="plan-fits">
        {fits.map((f) => (
          <span key={f.dayId} className={`plan-fit tiny${f.onTarget ? " ok" : ""}`}>{f.onTarget ? <Icons.check width={12} height={12} /> : <Icons.info width={12} height={12} />} {f.name}: <b className="num">{f.kcal.toLocaleString("en-GB")}</b> / {f.target.kcal.toLocaleString("en-GB")} kcal · <b className="num">{f.proteinG}</b> g protein</span>
        ))}
      </div>
      {gaps > 0 && <div className="tiny plan-warn allergy">{gaps} meal{gaps === 1 ? "" : "s"} had no recipe inside the diet and notes. Add a food there yourself.</div>}
      <div className="row" style={{ gap: 12 }}><button className="link" onClick={onAgain}><Icons.rotate width={13} height={13} style={{ verticalAlign: -2 }} /> Try another</button><button className="link" onClick={onClear}>Hide</button></div>
    </div>
  );
}

/* ---------- Food around a workout ---------- */

/** Training days: what to eat before and after the session, from the recipes, within the client's diet. */
export function WorkoutFuelCard({ session, seed, diet = [], notes = "", onOpen }: { session: string; seed: number; diet?: readonly RecipeTag[]; notes?: string; onOpen: (r: Recipe) => void }) {
  const { recipes: coach } = useCoachRecipes();
  const fuel = useMemo(() => workoutFuel({ coach, diet, notes, seed }), [coach, diet, notes, seed]);
  if (!fuel.before.length && !fuel.after.length) return null;
  const row = (title: string, when: string, picks: typeof fuel.before) => picks.length > 0 && (
    <div className="fuel-row">
      <div className="fuel-when"><b>{title}</b><span className="tiny">{when}</span></div>
      <div className="fuel-picks">
        {picks.map(({ r, why }) => (
          <button key={r.id} type="button" className="fuel-pick" onClick={() => onOpen(r)}>
            <span className="fuel-img"><RecipeImg r={r} small /></span>
            <b>{r.name}</b>
            <span className="tiny">{why}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <section>
      <div className="sect"><h2 className="h2">Fuel your session</h2><Label kind="insight">Insight</Label></div>
      <div className="card stack fuel-card">
        <div className="small">Today is <b style={{ color: "var(--text)" }}>{session}</b>. Carbs before give you energy to train, and protein after helps you recover.</div>
        {row("Before", "1 to 3 hours before", fuel.before)}
        {row("After", "Within 2 hours after", fuel.after)}
      </div>
    </section>
  );
}

/* ---------- Eating out ---------- */

function EatingOutSheet({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState(EATING_OUT[0]!.id);
  const g = EATING_OUT.find((x) => x.id === id) ?? EATING_OUT[0]!;
  return (
    <Sheet label="Eating out" onClose={onClose}>
      <div className="stack eatout" style={{ gap: 14 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">Eating out</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icons.close width={16} height={16} /></button></div>
        <div className="chips rcp-tags" role="tablist" aria-label="Where you're eating">
          {EATING_OUT.map((x) => <button key={x.id} role="tab" aria-selected={x.id === g.id} className={`chip ${x.id === g.id ? "on" : ""}`} onClick={() => setId(x.id)}>{x.title}</button>)}
        </div>
        <div>
          <h3 className="h1" style={{ margin: 0 }}>{g.title}</h3>
          <div className="small">{g.lead}</div>
        </div>
        <div className="eatout-block good">
          <div className="h3"><Icons.check width={16} height={16} /> Good picks</div>
          <ul>{g.picks.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="eatout-block watch">
          <div className="h3"><Icons.info width={16} height={16} /> Watch out for</div>
          <ul>{g.watch.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="eatout-tip small"><b>Tip:</b> {g.tip}</div>
        <div className="tiny">General guidance from APEX. Your coach's advice comes first, and ask staff about allergens.</div>
      </div>
    </Sheet>
  );
}

/* ---------- What's in my fridge ---------- */

const FRIDGE_KEY = "apex.fridge";
function readFridge(): number[] {
  try { const v = JSON.parse(localStorage.getItem(FRIDGE_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "number") : []; } catch { return []; }
}

/** The client ticks the foods they have; recipes they can make (or nearly make) show underneath. */
function FridgeSheet({ coach, diet, notes, onOpen, onClose }: { coach: Recipe[]; diet: readonly RecipeTag[]; notes: string; onOpen: (r: Recipe) => void; onClose: () => void }) {
  const foods = useMemo(() => fridgeFoods(coach), [coach]);
  const [have, setHave] = useState<Set<number>>(() => new Set(readFridge()));
  const save = (next: Set<number>) => {
    setHave(next);
    try { localStorage.setItem(FRIDGE_KEY, JSON.stringify([...next])); } catch { /* this visit only */ }
  };
  const toggle = (ids: number[]) => {
    const next = new Set(have);
    const on = ids.some((id) => have.has(id));
    ids.forEach((id) => (on ? next.delete(id) : next.add(id)));
    save(next);
  };
  const matches = useMemo(() => recipesFromFridge(have, { coach, diet, notes }), [have, coach, diet, notes]);
  const groups = [...new Set(foods.map((f) => f.group))];
  const ready = matches.filter((m) => !m.missing.length).length;
  const results = useRef<HTMLDivElement>(null);
  return (
    <Sheet label="What's in my fridge?" onClose={onClose}>
      <div className="stack fridge" style={{ gap: 14 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">What's in my fridge?</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icons.close width={16} height={16} /></button></div>
        <div className="small">Tick what you have. Oil, salt, spices and other cupboard basics are already counted.{diet.length ? ` Only ${diet.join(", ").toLowerCase()} recipes are shown.` : ""}</div>
        {groups.map((g) => (
          <div key={g}>
            <div className="tiny caps" style={{ marginBottom: 6 }}>{g}</div>
            <div className="chips" style={{ flexWrap: "wrap" }}>
              {foods.filter((f) => f.group === g).map((f) => { const on = f.ids.some((id) => have.has(id)); return <button key={f.name} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => toggle(f.ids)}>{f.name}</button>; })}
            </div>
          </div>
        ))}
        <div className="fridge-results" aria-live="polite" ref={results}>
          <div className="sect" style={{ marginBottom: 6 }}>
            <h3 className="h3">{have.size ? (ready ? `${ready} you can make now` : matches.length ? `${matches.length} you can nearly make` : "Nothing yet") : "Your recipes"}</h3>
            {have.size > 0 && <button className="link" onClick={() => save(new Set())}>Clear</button>}
          </div>
          {!have.size && <div className="small">Tick a few foods above to see what you can cook.</div>}
          {have.size > 0 && !matches.length && <div className="small">Tick a few more foods. Recipes show up when you're missing two things or fewer.</div>}
          {matches.length > 0 && (
            <>
              {ready > 0 && ready < matches.length && <div className="tiny" style={{ marginBottom: 6 }}>Then {matches.length - ready} more that need just one or two things.</div>}
              {!ready && <div className="tiny" style={{ marginBottom: 6 }}>Each needs just one or two more things.</div>}
              <div className="card flat list">
                {matches.slice(0, 20).map(({ r, missing }) => (
                  <button key={r.id} type="button" className="li fridge-hit" onClick={() => onOpen(r)}>
                    <span className="fridge-thumb"><RecipeImg r={r} small /></span>
                    <span className="grow" style={{ textAlign: "left" }}>
                      <b>{r.name}</b>
                      <span className={`tiny ${missing.length ? "" : "fridge-ok"}`}>{missing.length ? `Missing: ${missing.join(", ")}` : "You have everything"} · {r.minutes} min</span>
                    </span>
                    <Icons.forward width={15} height={15} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        {matches.length > 0 && (
          <button type="button" className="btn act block fridge-go" onClick={() => results.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            {ready ? `See ${ready} you can make now` : `See ${matches.length} you can nearly make`}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- Coach: their own recipes ---------- */

function CoachRecipesSheet({ recipes, api, onChanged, onClose }: { recipes: Recipe[]; api: NonNullable<ReturnType<typeof useCoachRecipes>["api"]>; onChanged: () => void; onClose: () => void }) {
  const [edit, setEdit] = useState<Recipe | null>(null);
  if (edit) return <RecipeEditor key={edit.id} start={edit} isNew={!recipes.some((r) => r.id === edit.id)} api={api} onDone={() => { setEdit(null); onChanged(); }} onClose={onClose} />;
  return (
    <Sheet label="My recipes" onClose={onClose}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">My recipes</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icons.close width={16} height={16} /></button></div>
        <div className="small">Your own recipes sit next to the APEX library. Your clients see them, and you can put them in any meal plan.</div>
        <button className="btn act" onClick={() => setEdit(newCoachRecipe())}><Icons.plus width={16} height={16} /> New recipe</button>
        {recipes.length ? (
          <div className="card flat list">
            {recipes.map((r) => (
              <button key={r.id} type="button" className="li plan-hit" onClick={() => setEdit(r)}>
                <RecipeImg r={r} small className="plan-thumb" />
                <span className="grow" style={{ textAlign: "left" }}>{r.name}<span className="tiny"> · {mealLabel(r.meal)}</span></span>
                <span className="tiny num">{recipeMacros(r).kcal} kcal</span><Icons.forward width={14} height={14} />
              </button>
            ))}
          </div>
        ) : <div className="card small">No recipes yet. Write one in a minute: pick the foods, add the method and a photo if you have one.</div>}
      </div>
    </Sheet>
  );
}

function RecipeEditor({ start, isNew, api, onDone, onClose }: { start: Recipe; isNew: boolean; api: NonNullable<ReturnType<typeof useCoachRecipes>["api"]>; onDone: () => void; onClose: () => void }) {
  const [r, setR] = useState<Recipe>(start);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const m = recipeMacros(r);
  const set = (patch: Partial<Recipe>) => { setR({ ...r, ...patch }); setError(null); };
  const hits = q.trim() ? searchFoods(FOODS, q, 6) : [];
  const save = async () => {
    const problem = recipeProblem(r);
    if (problem) return setError(problem);
    setBusy(true);
    try { await api.save(r); onDone(); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save the recipe."); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!confirm(`Delete ${r.name || "this recipe"}? Meal plans that use it will show it as a plain line.`)) return;
    setBusy(true);
    try { await api.remove(r.id); onDone(); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't delete the recipe."); } finally { setBusy(false); }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try { set({ photo: await recipePhotoFromFile(f) }); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't use that photo."); }
  };
  return (
    <Sheet label={isNew ? "New recipe" : "Edit recipe"} onClose={onClose}>
      <div className="stack rcp-edit" style={{ gap: 12 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">{isNew ? "New recipe" : "Edit recipe"}</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icons.close width={16} height={16} /></button></div>
        <button type="button" className="rcp-edit-photo" style={{ ["--tone" as string]: MEAL_TONE[r.meal] }} onClick={() => file.current?.click()}>
          {r.photo ? <img src={r.photo} alt="" /> : <span className="rcp-noimg"><Icons.camera width={26} height={26} /><span className="small">Add a photo</span></span>}
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {r.photo && <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => set({ photo: undefined })}>Remove photo</button>}
        <input id="rcp-name" className="field" maxLength={80} placeholder="Recipe name" value={r.name} onChange={(e) => set({ name: e.target.value })} />
        <div className="seg" role="radiogroup" aria-label="Meal">
          {MEALS.map((x) => <button key={x.key} type="button" role="radio" aria-checked={r.meal === x.key} className={r.meal === x.key ? "on" : ""} onClick={() => set({ meal: x.key })}>{x.label}</button>)}
        </div>
        <label className="row small" style={{ gap: 8 }}>Takes
          <input id="rcp-minutes" className="field num" style={{ width: 80 }} type="number" inputMode="numeric" min={1} max={600} value={r.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} /> minutes
        </label>
        <div className="chips" role="group" aria-label="Tags">
          {TAGS.map((t) => <button key={t} type="button" className={`chip ${r.tags.includes(t) ? "on" : ""}`} aria-pressed={r.tags.includes(t)} onClick={() => set({ tags: r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t] })}>{t}</button>)}
        </div>
        <div>
          <div className="sect" style={{ marginBottom: 6 }}><h3 className="h3">Ingredients</h3><span className="tiny num">{m.kcal} kcal · P {m.proteinG} · C {m.carbsG} · F {m.fatG}</span></div>
          <div className="card flat list">
            {r.ingredients.map((i, n) => {
              const f = FOODS.find((x) => x.id === i.foodId);
              const setFactor = (v: number) => set({ ingredients: r.ingredients.map((x, k) => (k === n ? { ...x, factor: v } : x)) });
              return (
                <div key={`${i.foodId}-${n}`} className="li row" style={{ gap: 6 }}>
                  <span className="grow small">{f?.name}</span>
                  <div className="nut-step sm" role="group" aria-label={`Amount of ${f?.name}`}>
                    <button type="button" aria-label="Less" onClick={() => setFactor(Math.max(0.25, Math.round((i.factor - 0.25) * 100) / 100))}>−</button><b className="num">{i.factor}</b><button type="button" aria-label="More" onClick={() => setFactor(Math.min(20, i.factor + 0.25))}>+</button>
                  </div>
                  <button className="iconbtn" aria-label={`Remove ${f?.name}`} onClick={() => set({ ingredients: r.ingredients.filter((_, k) => k !== n) })}><Icons.close width={14} height={14} /></button>
                </div>
              );
            })}
            <div className="li"><input id="rcp-food" className="field" style={{ width: "100%" }} placeholder="Add a food, e.g. chicken, rice, spinach" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {hits.map((f) => (
              <button key={f.id} type="button" className="li plan-hit" onClick={() => { set({ ingredients: [...r.ingredients, { foodId: f.id, factor: 1 }] }); setQ(""); }}>
                <span className="grow" style={{ textAlign: "left" }}>{f.name}</span><span className="tiny num">{f.kcal} kcal</span><Icons.plus width={15} height={15} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3 className="h3">Method</h3>
          <ol className="rcp-steps rcp-steps-edit">
            {r.steps.map((st, n) => (
              <li key={n}>
                <div className="row" style={{ gap: 6 }}>
                  <textarea className="field" rows={2} maxLength={400} aria-label={`Step ${n + 1}`} value={st} onChange={(e) => set({ steps: r.steps.map((x, k) => (k === n ? e.target.value : x)) })} />
                  {r.steps.length > 1 && <button className="iconbtn" aria-label={`Remove step ${n + 1}`} onClick={() => set({ steps: r.steps.filter((_, k) => k !== n) })}><Icons.close width={14} height={14} /></button>}
                </div>
              </li>
            ))}
          </ol>
          {r.steps.length < MAX_RECIPE_STEPS && <button className="link" onClick={() => set({ steps: [...r.steps, ""] })}>+ Add a step</button>}
        </div>
        {error && <div className="small" role="alert" style={{ color: "var(--warn)" }}>{error}</div>}
        <button className="btn act block" disabled={busy} onClick={() => void save()}>{isNew ? "Save recipe" : "Save changes"}</button>
        {!isNew && <button className="link" style={{ alignSelf: "flex-start", color: "var(--crit)" }} disabled={busy} onClick={() => void remove()}>Delete recipe</button>}
      </div>
    </Sheet>
  );
}

/* ---------- Client: what fits what's left today ---------- */

/** Recipes that fit the calories still to eat today and help most with protein. Rules, not AI: the client picks. */
export function FitsWhatsLeft({ left, meal, diet = [], onOpen }: { left: { kcal: number; proteinG: number }; meal: Meal; diet?: readonly RecipeTag[]; onOpen: (r: Recipe) => void }) {
  const { recipes: coach } = useCoachRecipes();
  const picks = fitsWhatsLeft(left, meal, { diet, coach });
  if (!picks.length) return null;
  return (
    <section aria-label="What fits what's left">
      <div className="sect"><h2 className="h2">Fits what's left</h2><Label kind="insight">Insight</Label></div>
      <p className="tiny" style={{ margin: "0 0 8px" }}><span className="num">{Math.round(left.kcal).toLocaleString("en-GB")} kcal</span>{left.proteinG > 0 ? <> and <span className="num">{Math.round(left.proteinG)} g</span> protein</> : null} to go today. These fit.</p>
      <div className="fit-row">
        {picks.map((p) => (
          <button key={p.recipe.id} type="button" className="fit-card" onClick={() => onOpen(p.recipe)}>
            <RecipeImg r={p.recipe} className="fit-img" />
            <b>{p.recipe.name}</b>
            <span className="tiny num">{p.kcal} kcal · {p.proteinG} g protein</span>
          </button>
        ))}
      </div>
    </section>
  );
}
