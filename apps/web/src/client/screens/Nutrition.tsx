import { savedMealFrom, FOODS, RECIPES, HERO_IMAGES, dashBody, dashFood, dashWin, MEALS, addDays, parseMeal, dayTotals, lastMeal, localDate, loggingStreak, macroSplit, parseNumber, recentFoods, scalePortion, searchFoods, weekNutrition, weekDaysOf, targetsFor, workoutOn, type Food, type FoodEntry, type Meal, type MealItem, type Recipe, planItemFromRecipe, foodAmount, foodAmountToMetric, microTotals, scaleMicros, styleShows, portionsForTargets, type SavedMeal } from "@apex/core";
import { FuelHero, Icons, Sheet, dashPop, MacroTable, MicroStrip, WeekFuel, useUnits } from "@apex/ui";
import { useRef, useState } from "react";
import { useApexState } from "@apex/core/react";
import { ClientPlan, RecipeSheet, RecipeShelf, WorkoutFuelCard } from "../../app/MealPlanParts";
import { useStore } from "../../data/StoreContext";
import { BarcodeScan } from "./BarcodeScan";
import { useAppInfo } from "../../app/AppContext";
import { LifestyleStatus } from "../../app/LifestyleParts";
import { LabelScan, ProteinSpread, MealPhoto, MealPhotoButton, PortionBoard, PortionLogger, SaveMealLink, SavedMeals, portionEntry, useOnlineFoods } from "../../app/NutritionStyleParts";
import { useLifestyle, useLifestyleStore } from "../../data/LifestyleContext";
import { useFeatures } from "../../data/features";
import { ClientSupplements } from "../../app/SupplementParts";
import { ClientMealNotes } from "../../app/MealNoteParts";
import { useDictation } from "../../app/handsFree";
import { FoodGrade, FoodScanner, type ScanMode } from "../../app/FoodScanParts";
import { ShoppingTab } from "../../app/ShoppingParts";
import { FitsWhatsLeft } from "../../app/MealPlanParts";
import { useShopping } from "../../data/shopping";
import { useCoachFoods } from "../../data/coachRecipes";
import { FinishDay, WindowTimer } from "../../app/NutritionRound2Parts";

type NutView = "today" | "plan" | "recipes" | "list" | "week";
const NUT_VIEWS: [NutView, string][] = [["today", "Today"], ["plan", "Plan"], ["recipes", "Recipes"], ["list", "List"], ["week", "Week"]];

const RECIPES_COUNT = RECIPES.length;

const mealNow = (): Meal => {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack";
};

/** The client's food log for today, against the targets the coach set. */
export function ClientNutrition({ say }: { say?: (m: string) => void } = {}) {
  const u = useUnits();
  const store = useLifestyleStore();
  const s = useLifestyle();
  const { coachName } = useAppInfo();
  const today = localDate(new Date());
  // The day being looked at or logged: today by default, any day of this week from the strip.
  const [day, setDay] = useState(today);
  const [meal, setMeal] = useState<Meal>(mealNow);
  const [tab, setTab] = useState<"search" | "recent" | "describe">("search");
  // Three tidy views instead of one long page: what you eat today, your coach's plan and recipes, and how the week went.
  const [view, setView] = useState<NutView>("today");
  // Adding food happens in a sheet for one meal, opened from that meal, so Today stays short.
  const [adding, setAdding] = useState(false);
  const openAdd = (m: Meal) => { setMeal(m); setTab("search"); setAdding(true); };
  const [said, setSaid] = useState("");
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [scan, setScan] = useState(false);
  const [label, setLabel] = useState(false);
  // The one food scanner (plate, barcode, label), opened from the Scan button or the add sheet.
  const [scanner, setScanner] = useState<ScanMode | null>(null);
  const shop = useShopping();
  // The food picked from the list, waiting for its amount.
  const [pick, setPick] = useState<{ food: Food; portions: number } | null>(null);
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState(false);
  const [keepFood, setKeepFood] = useState(true);
  const [qa, setQa] = useState({ name: "", kcal: "", p: "", c: "", f: "", fi: "", su: "", sa: "" });
  const { program, workout } = useApexState(useStore());
  const eaten = dayTotals(s.food, day);
  // Training day or rest day, from the client's program for this week.
  const session = workoutOn(program, workout.week, day);
  const hasProgram = program.days.length > 0;
  const t = s.targets ? targetsFor(s.targets, !!session) : null;
  const days = weekDaysOf(today);
  const week = weekNutrition(s.food, days);
  const todays = s.food.filter((f) => f.day === day);
  const recent = recentFoods(s.food);
  const isToday = day === today;
  const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  // The coach's own foods come first, then the APEX list.
  const { foods: coachFoods } = useCoachFoods();
  const hits = [...searchFoods(coachFoods, q, 6), ...searchFoods(FOODS, q)];
  // How the coach wants this client to track: full macros, protein and calories, hand portions or photos.
  const look = styleShows(s.style);
  const portionTarget = s.portionTargets ?? (t ? portionsForTargets(t) : { protein: 5, veg: 6, carbs: 5, fats: 4 });
  // Anything not in the built-in list: Open Food Facts, once the list runs short.
  const online = useOnlineFoods(q, look.numbers && tab === "search" && hits.length < 4);
  const dashOn = useFeatures()("dash");
  // Dash pops up for the meal, or for the bigger win it just made: protein goal hit, or the day landing on target.
  const fed = (added: { kcal: number; proteinG: number } = { kcal: 0, proteinG: 0 }) => {
    if (!dashOn) return;
    const before = dayTotals(store.get().food.filter((f) => f.day === day && !justAdded.current.has(f.id)), day);
    justAdded.current.clear();
    const win = !t || !look.numbers ? "meal"
      : before.proteinG < t.proteinG && before.proteinG + added.proteinG >= t.proteinG ? "protein"
      : before.kcal < t.kcal * 0.9 && before.kcal + added.kcal >= t.kcal * 0.9 && before.kcal + added.kcal <= t.kcal * 1.05 ? "on-target"
      : "meal";
    const w = dashWin(win);
    dashPop(w.clip, w.line);
  };
  const justAdded = useRef(new Set<string>());
  const addEntry = (f: FoodEntry) => { justAdded.current.add(f.id); store.addFood(f); };
  const logSaved = (m: SavedMeal) => { const items = m.items.map((i) => ({ ...i, id: crypto.randomUUID(), day, meal })); items.forEach(addEntry); say?.(`${m.name} logged`); fed(items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, proteinG: a.proteinG + i.proteinG }), { kcal: 0, proteinG: 0 })); };
  const streak = loggingStreak(s.food, today);
  const yesterdayFood = todays.length ? [] : s.food.filter((f) => f.day === addDays(day, -1));
  const split = macroSplit(eaten);
  // Dash on the top card: waiting, eating, flexing at the protein goal, cheering on target. Her body follows the logging streak.
  const dashMeal = dashFood(eaten, look.numbers ? t : null, todays.length, dashBody(streak));
  const planSplit = t ? macroSplit(t) : null;

  const add = (e: Omit<FoodEntry, "id" | "day" | "meal">) => { addEntry({ ...e, id: crypto.randomUUID(), day, meal }); fed(e); };
  const logPlate = async (items: { name: string; kcal: number; proteinG: number; carbsG: number; fatG: number }[], blob: Blob | null) => {
    // The photo rides on the first food, so the coach sees the plate with what was logged.
    const photo = blob ? await store.uploadMealPhoto(blob) : null;
    items.forEach((i, n) => addEntry({ ...i, id: crypto.randomUUID(), day, meal, ...(n === 0 && photo ? { photo } : {}) }));
    setScanner(null);
    say?.(`Plate logged to ${MEALS.find((m) => m.key === meal)?.label.toLowerCase()}`);
    fed(items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, proteinG: a.proteinG + i.proteinG }), { kcal: 0, proteinG: 0 }));
  };
  const qaKcal = parseNumber(qa.kcal);
  const addQuick = () => {
    if (!qa.name.trim() || qaKcal === null) return;
    const opt = (k: "fibreG" | "sugarG" | "saltG", v: string) => { const n = parseNumber(v); return n === null ? {} : { [k]: n }; };
    const entry = { name: qa.name.trim(), kcal: qaKcal, proteinG: parseNumber(qa.p) ?? 0, carbsG: parseNumber(qa.c) ?? 0, fatG: parseNumber(qa.f) ?? 0, ...opt("fibreG", qa.fi), ...opt("sugarG", qa.su), ...opt("saltG", qa.sa) };
    add(entry);
    // My foods: kept with the saved meals, so it shows at the top of Add food next time and logs in one tap.
    if (keepFood && s.styleReady) { store.saveMeal(savedMealFrom(entry.name, meal, [{ ...entry, id: "", day, meal }], crypto.randomUUID())); say?.(`${entry.name} saved to your foods`); }
    setQa({ name: "", kcal: "", p: "", c: "", f: "", fi: "", su: "", sa: "" });
    setQuick(false);
  };

  if (s.status !== "ready") return <><div><div className="eyebrow">Nutrition</div><h1 className="h1">Food today</h1></div><LifestyleStatus state={s} /></>;
  return (
    <>
      <div className="seg nut-views" role="tablist" aria-label="Nutrition">
        {NUT_VIEWS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{label}</button>)}
      </div>
      {(view === "today" || view === "plan") && <div className="daystrip nut-days" role="tablist" aria-label="Day of the week">
        {days.map((d) => {
          const logged = s.food.some((f) => f.day === d);
          const future = d > today;
          return (
            <button key={d} type="button" role="tab" aria-selected={d === day} disabled={future}
              className={`day${d === today ? " today" : ""}${d === day ? " pick" : ""}${logged ? " logged" : ""}`} style={future ? { opacity: 0.45 } : undefined} onClick={() => setDay(d)}>
              <small>{new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2)}</small>
              <b>{Number(d.slice(8))}</b>
              <i />
            </button>
          );
        })}
      </div>}
      {view === "today" && <>
      <FuelHero
        kicker={`Nutrition · ${isToday ? "today" : dayName(day)}`}
        pills={<>{hasProgram && <span className="fh-pill">{session ? <><Icons.train width={13} height={13} />Training day</> : <><Icons.sleep width={13} height={13} />Rest day</>}</span>}{streak > 1 && <span className="fh-pill"><Icons.flame width={13} height={13} />{streak} days</span>}</>}
        clip={dashMeal.clip}
        photo={dashOn ? undefined : HERO_IMAGES.meal.src}
        line={dashOn ? dashMeal.line : t ? `${Math.round(eaten.kcal).toLocaleString("en-GB")} of ${t.kcal.toLocaleString("en-GB")} kcal so far.` : "Log what you eat today."}
        eaten={look.numbers ? eaten.kcal : null}
        goal={look.numbers && t ? t.kcal : null}
        macros={t && look.numbers ? [
          { label: "Protein", value: eaten.proteinG, target: t.proteinG, colour: "var(--viz-1)" },
          ...(look.carbsFat ? [
            { label: "Carbs", value: eaten.carbsG, target: t.carbsG, colour: "var(--act)" },
            { label: "Fat", value: eaten.fatG, target: t.fatG, colour: "var(--viz-3)" },
          ] : []),
        ] : undefined}
        note={t?.note ? <><b>{coachName}:</b> {t.note}</> : !t && look.numbers ? `${coachName} hasn't set your targets yet. Log what you eat and they'll use it to set them.` : undefined}
      >
        {look.portions && <><PortionBoard food={s.food} day={day} target={portionTarget} /><p className="tiny">Your hands are your guide: {coachName} set these for you. No weighing, no counting.</p></>}
        {look.photoFirst && <div className="fh-photos small"><b className="num">{todays.filter((f) => f.photo).length}</b> meal photo{todays.filter((f) => f.photo).length === 1 ? "" : "s"} {isToday ? "today" : `on ${dayName(day)}`}. {coachName} sees each one.</div>}
        {t?.kind === "rest" && look.numbers && <p className="tiny" style={{ margin: 0 }}>Rest day targets from {coachName}: fewer carbs, same protein.</p>}
      </FuelHero>

      {isToday && s.targets?.eatingWindow && <WindowTimer w={s.targets.eatingWindow} coachName={coachName} />}

      {!look.photoFirst && (
        <div className="nut-findrow">
          <button type="button" className="nut-findbar" onClick={() => openAdd(mealNow())}>
            <Icons.search width={17} height={17} /><span className="grow">{look.numbers ? "Search or describe a food" : "Log a meal with your hands"}</span>
          </button>
          {look.numbers && <button type="button" className="nut-scanbtn" aria-label="Scan food: plate, barcode or label" onClick={() => { setMeal(mealNow()); setScanner("plate"); }}><Icons.camera width={18} height={18} /><span>Scan</span></button>}
        </div>
      )}

      {yesterdayFood.length > 0 && !look.photoFirst && (
        <div className="card nut-repeat">
          <div className="grow"><div className="h3">Same day as {dayName(addDays(day, -1))}?</div><div className="tiny">{yesterdayFood.length} foods · <span className="num">{Math.round(yesterdayFood.reduce((a, f) => a + f.kcal, 0)).toLocaleString("en-GB")} kcal</span></div></div>
          <button className="btn sm ghost" onClick={() => yesterdayFood.forEach((f) => store.addFood({ ...f, id: crypto.randomUUID(), day }))}>Copy day</button>
        </div>
      )}

      {MEALS.map((m) => {
        const list = todays.filter((f) => f.meal === m.key);
        const kcal = list.reduce((a, f) => a + f.kcal, 0);
        const prev = list.length ? null : lastMeal(s.food, day, m.key);
        return (
          <section key={m.key}>
            <div className="sect"><h2 className="h2">{m.label}</h2><span className="row" style={{ gap: 8 }}>{look.numbers && <span className="tiny num">{kcal ? `${Math.round(kcal)} kcal` : ""}</span>}{!look.photoFirst && <MealPhotoButton meal={m.key} onAdded={(photo) => store.addFood({ id: crypto.randomUUID(), day, meal: m.key, name: `${m.label} photo`, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, photo })} />}</span></div>
            <div className="card flat list">
              {list.map((f) => (
                <div key={f.id} className={`li${f.photo ? " has-photo" : ""}`}>
                  {f.photo && <MealPhoto photo={f.photo} alt={`${m.label} photo`} className="mp-thumb" />}
                  <div className="grow"><div className="h3">{f.name}</div>{look.numbers && f.kcal > 0 && <div className="food-meta"><span className="tiny num">{f.portions ? "about " : ""}{Math.round(f.kcal)} kcal</span><span className="mpills" aria-label={`Protein ${f.proteinG} g${look.carbsFat ? `, carbs ${f.carbsG} g, fat ${f.fatG} g` : ""}`}>
                    <span className="mpill p">P {f.proteinG}</span>{look.carbsFat && <><span className="mpill c">C {f.carbsG}</span><span className="mpill f">F {f.fatG}</span></>}
                  </span></div>}</div>
                  <button className="iconbtn" aria-label={`Remove ${f.name}`} onClick={() => store.removeFood(f.id)}><Icons.close width={16} height={16} /></button>
                </div>
              ))}
              <ClientMealNotes day={day} meal={m.key} coachName={coachName} />
              {prev && !look.photoFirst && (
                <div className="li nut-repeat">
                  <div className="grow"><div className="small" style={{ color: "var(--text)" }}>Same as {dayName(prev.day)}?</div><div className="tiny">{prev.items.map((f) => f.name).join(", ")} · <span className="num">{Math.round(prev.items.reduce((a, f) => a + f.kcal, 0))} kcal</span></div></div>
                  <button className="btn sm ghost" onClick={() => prev.items.forEach((f) => store.addFood({ ...f, id: crypto.randomUUID(), day }))}>Repeat</button>
                </div>
              )}
              {look.numbers && <SaveMealLink meal={m.key} entries={list} say={say} />}
              {look.photoFirst
                ? <div className="li"><MealPhotoButton big meal={m.key} onAdded={(photo) => store.addFood({ id: crypto.randomUUID(), day, meal: m.key, name: `${m.label} photo`, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, photo })} /></div>
                : <button className="li link nut-add" style={{ minHeight: 44 }} onClick={() => openAdd(m.key)}><Icons.plus width={15} height={15} /> Add to {m.label.toLowerCase()}</button>}
            </div>
          </section>
        );
      })}

      {isToday && t && look.numbers && !(s.mealPlan && s.mealPlan.days.length > 0) && todays.length > 0 && (
        <FitsWhatsLeft left={{ kcal: t.kcal - eaten.kcal, proteinG: t.proteinG - eaten.proteinG }} meal={mealNow()} diet={s.intake?.answers.diet ?? []} onOpen={setRecipe} />
      )}

      {look.numbers && isToday && <FinishDay food={s.food} day={day} targets={t} streak={streak} coachName={coachName} dash={dashOn} />}

      <ClientSupplements day={day} training={hasProgram ? !!session : null} coachName={coachName} dash={dashOn} />

      {adding && (
        <Sheet label="Add food" onClose={() => setAdding(false)}>
          <div className="stack nut-addsheet">
      {look.portions && (
        <section className="card stack" id="portionlog" tabIndex={-1}>
          <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">Log with your hands</h2>{!isToday && <span className="tiny">to {dayName(day)}</span>}{!look.numbers && <button className="iconbtn" aria-label="Close" onClick={() => setAdding(false)}><Icons.close width={16} height={16} /></button>}</div>
          <div className="chips" role="group" aria-label="Meal">
            {MEALS.map((m) => <button key={m.key} className={`chip ${meal === m.key ? "on" : ""}`} aria-pressed={meal === m.key} onClick={() => setMeal(m.key)}>{m.label}</button>)}
          </div>
          <PortionLogger meal={meal} onLog={(p) => { add(portionEntry(p)); say?.(`Added to ${MEALS.find((x) => x.key === meal)?.label.toLowerCase()}`); }} />
        </section>
      )}
      {look.numbers && <section className="card stack">
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">Add food</h2><span className="row" style={{ gap: 8 }}>{!isToday && <span className="tiny">to {dayName(day)}</span>}<button className="iconbtn" aria-label="Close" onClick={() => setAdding(false)}><Icons.close width={16} height={16} /></button></span></div>
        <div className="chips" role="group" aria-label="Meal">
          {MEALS.map((m) => <button key={m.key} className={`chip ${meal === m.key ? "on" : ""}`} aria-pressed={meal === m.key} onClick={() => setMeal(m.key)}>{m.label}</button>)}
        </div>
        <SavedMeals meal={meal} onLog={logSaved} />
        <div className="seg" role="tablist" aria-label="Find food">
          <button type="button" role="tab" aria-selected={tab === "search"} className={tab === "search" ? "on" : ""} onClick={() => setTab("search")}>Search</button>
          {recent.length > 0 && <button type="button" role="tab" aria-selected={tab === "recent"} className={tab === "recent" ? "on" : ""} onClick={() => setTab("recent")}>Recent</button>}
          <button type="button" role="tab" aria-selected={tab === "describe"} className={tab === "describe" ? "on" : ""} onClick={() => { setTab("describe"); setTimeout(() => document.getElementById("mealtext")?.focus(), 0); }}>Describe</button>
        </div>
        {tab === "describe" && <DescribeMeal text={said} setText={setSaid} mealLabel={MEALS.find((m) => m.key === meal)?.label.toLowerCase() ?? ""}
          onAdd={(items) => { items.forEach((i) => add({ name: i.name, kcal: i.kcal, proteinG: i.proteinG, carbsG: i.carbsG, fatG: i.fatG })); setSaid(""); }} />}
        {tab === "recent" && recent.length > 0 && (
          <div className="card flat list">
            {recent.map((f) => (
              <div key={f.name} className="li">
                <div className="grow"><div className="h3">{f.name}</div><div className="tiny num">{Math.round(f.kcal)} kcal · P {f.proteinG} · C {f.carbsG} · F {f.fatG}</div></div>
                <button className="iconbtn" aria-label={`Add ${f.name}`} onClick={() => add(f)}><Icons.plus width={18} height={18} /></button>
              </div>
            ))}
          </div>
        )}
        {(tab === "search" || (tab === "recent" && recent.length === 0)) && (
          <div className="row" style={{ gap: 8 }}>
            <input id="foodsearch" autoFocus className="field" style={{ flex: 1 }} placeholder="Search common foods" value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="iconbtn nut-scan" aria-label="Scan a barcode" onClick={() => setScan(true)}><Icons.scan width={20} height={20} /></button>
            <button type="button" className="iconbtn nut-scan" aria-label="Read a nutrition label" onClick={() => setLabel(true)}><Icons.file width={20} height={20} /></button>
            <button type="button" className="iconbtn nut-scan" aria-label="Snap your plate" onClick={() => setScanner("plate")}><Icons.camera width={20} height={20} /></button>
          </div>
        )}
        {label && <LabelScan onClose={() => setLabel(false)} onFound={(f) => { setLabel(false); setTab("search"); setPick({ food: f, portions: 1 }); }} />}
        {scan && <BarcodeScan onClose={() => setScan(false)}
          onFound={(f) => { setScan(false); setTab("search"); setPick({ food: f, portions: 1 }); }}
          onQuickAdd={() => { setScan(false); setQuick(true); }} />}
        {(tab === "search" || (tab === "recent" && recent.length === 0)) && q && (
          <div className="card flat list">
            {hits.map((f) => (
              <div key={f.id} className="li">
                <div className="grow"><div className="h3">{f.name}</div><div className="tiny num">{f.group === "Your coach" && <span className="cf-tag">From {coachName}</span>}{f.kcal} kcal · P {f.protein} · C {f.carbs} · F {f.fat}</div></div>
                <button className="btn sm act" onClick={() => setPick({ food: f, portions: 1 })}>Add</button>
              </div>
            ))}
            {online.foods.filter((o) => !hits.some((h) => h.name === o.name)).map((f) => (
              <div key={f.id} className="li">
                <div className="grow"><div className="h3">{f.name}</div><div className="tiny num">{f.kcal} kcal · P {f.protein} · C {f.carbs} · F {f.fat}</div></div>
                <button className="btn sm act" onClick={() => setPick({ food: f, portions: 1 })}>Add</button>
              </div>
            ))}
            {online.state === "loading" && <div className="li tiny" role="status">Searching shop products…</div>}
            {(online.state === "done" || online.state === "error" || q.trim().length < 3) && hits.length === 0 && online.foods.length === 0 && <div className="li small">{online.state === "error" ? "Couldn't reach the product database. " : "Nothing found. "}Scan the barcode or the label, or use quick add below.</div>}
            {online.foods.length > 0 && <div className="li tiny">Shop products from Open Food Facts, a free open database. Check them against the pack.</div>}
          </div>
        )}
        {pick && <AmountPicker key={pick.food.id} food={pick.food} mealLabel={MEALS.find((m) => m.key === meal)?.label.toLowerCase() ?? ""}
          onCancel={() => setPick(null)}
          onAdd={(portions) => {
            const base = { kcal: pick.food.kcal, proteinG: pick.food.protein, carbsG: pick.food.carbs, fatG: pick.food.fat };
            const grams = pick.food.grams ? Math.round(pick.food.grams * portions) : null;
            const amount = grams ? foodAmount(grams, /ml\b/.test(pick.food.name) ? "ml" : "g", u.weight) : null;
            const name = portions === 1 ? pick.food.name : amount ? `${pick.food.name.replace(/,\s*[^,]*$/, "")}, ${amount.value} ${amount.unit}` : `${pick.food.name} × ${portions}`;
            add({ name, ...scalePortion(base, portions), ...scaleMicros({ fibreG: pick.food.fibre, sugarG: pick.food.sugar, saltG: pick.food.salt }, portions) });
            setPick(null); setQ("");
          }} />}
        {quick ? (
          <div className="stack" style={{ gap: 10 }}>
            <input id="qa-name" className="field" placeholder="What did you eat?" maxLength={120} value={qa.name} onChange={(e) => setQa({ ...qa, name: e.target.value })} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6 }}>
              {([["kcal", "kcal"], ["p", "Protein g"], ["c", "Carbs g"], ["f", "Fat g"]] as const).map(([k, l]) => (
                <label key={k} className="tiny" style={{ display: "flex", flexDirection: "column", gap: 4 }}>{l}<input id={`qa-${k}`} className="field num" inputMode="decimal" value={qa[k]} onChange={(e) => setQa({ ...qa, [k]: e.target.value })} /></label>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>
              {([["fi", "Fibre g"], ["su", "Sugar g"], ["sa", "Salt g"]] as const).map(([k, l]) => (
                <label key={k} className="tiny" style={{ display: "flex", flexDirection: "column", gap: 4 }}>{l} · optional<input id={`qa-${k}`} className="field num" inputMode="decimal" value={qa[k]} onChange={(e) => setQa({ ...qa, [k]: e.target.value })} /></label>
              ))}
            </div>
            {s.styleReady && <label className="small row" style={{ gap: 8 }}><input type="checkbox" checked={keepFood} onChange={(e) => setKeepFood(e.target.checked)} /> Save to my foods for next time</label>}
            <button className="btn act block" disabled={!qa.name.trim() || qaKcal === null} onClick={addQuick}>Add to {MEALS.find((m) => m.key === meal)?.label.toLowerCase()}</button>
          </div>
        ) : (
          <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setQuick(true)}>+ Quick add calories and macros</button>
        )}
      </section>}

            {todays.filter((f) => f.meal === meal).length > 0 && <button className="btn sec block" onClick={() => setAdding(false)}>Done · {todays.filter((f) => f.meal === meal).length} in {MEALS.find((m) => m.key === meal)?.label.toLowerCase()}</button>}
          </div>
        </Sheet>
      )}
      </>}
      {scanner && <FoodScanner start={scanner} meal={meal} onMeal={setMeal} onClose={() => setScanner(null)}
        onFood={(f) => { setScanner(null); setAdding(true); setTab("search"); setPick({ food: f, portions: 1 }); }}
        onQuickAdd={() => { setScanner(null); setAdding(true); setQuick(true); }}
        onPlate={logPlate} />}
      {view === "plan" && <>
      {s.mealPlan && s.mealPlan.days.length > 0 && (
        <ClientPlan key={`${day}-${!!session}`} onShop={() => setView("list")} plan={s.mealPlan} food={s.food} day={day} coachName={coachName} training={hasProgram ? !!session : null}
          onLog={(m, items) => items.forEach((i) => store.addFood({ id: crypto.randomUUID(), day, meal: m, name: i.name, kcal: i.kcal, proteinG: i.proteinG, carbsG: i.carbsG, fatG: i.fatG }))} />
      )}

      {session && day >= today && (
        <WorkoutFuelCard session={session.name} seed={Number(day.slice(8))} diet={s.intake?.answers.diet ?? []} notes={s.intake?.answers.foodNotes ?? ""} onOpen={setRecipe} />
      )}

        {!(s.mealPlan && s.mealPlan.days.length > 0) && <div className="card small">{coachName} hasn't set you a meal plan yet. Browse <button className="link" onClick={() => setView("recipes")}>Recipes</button> for ideas: any of them can be logged in one tap.</div>}
        {s.mealPlan && s.mealPlan.days.length > 0 && <button type="button" className="fridge-cta" onClick={() => setView("recipes")}><span className="fridge-ic"><Icons.food width={20} height={20} /></span><span className="grow"><b>Swap a meal?</b><span className="tiny">{RECIPES_COUNT} recipes with photos, all ready to log</span></span><Icons.forward width={16} height={16} /></button>}
      </>}
      {view === "recipes" && <RecipeShelf key={(s.intake?.answers.diet ?? []).join()} diet={s.intake?.answers.diet ?? []} foodNotes={s.intake?.answers.foodNotes ?? ""} onOpen={setRecipe} featureMeal={mealNow()} seed={Number(today.slice(8))} />}
      {view === "list" && <ShoppingTab plan={s.mealPlan ?? null} coachName={coachName} onRecipes={() => setView("recipes")} />}
      {view === "week" && <>
      {split && look.carbsFat && (
        <section className="card stack" style={{ gap: 10 }}>
          <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Where your calories come from</h3><span className="tiny">{isToday ? "Today" : dayName(day)}</span></div>
          <SplitBar label="Eaten" s={split} />
          {planSplit && <SplitBar label="Plan" s={planSplit} muted />}
          <div className="rc-legend tiny"><span><i style={{ background: "var(--viz-1)" }} />Protein</span><span><i style={{ background: "var(--act)" }} />Carbs</span><span><i style={{ background: "var(--viz-3)" }} />Fat</span></div>
        </section>
      )}

      {t && look.numbers && <ProteinSpread food={s.food} day={day} proteinG={t.proteinG} />}

      {week.loggedDays > 0 && look.numbers && (
        <section>
          <div className="sect"><h2 className="h2">This week</h2><span className="tiny">{week.loggedDays} of 7 days logged</span></div>
          <div className="card stack">
            <WeekFuel days={week.days.map((d) => ({ day: d.day, kcal: d.totals.kcal, logged: d.logged }))} goal={t?.kcal ?? null} selected={day} onSelect={(d) => { if (d <= today) setDay(d); }} />
            <div className="wf-stats">
              <div><span className="tiny">Average a day</span><b>{week.avg.kcal.toLocaleString("en-GB")}</b></div>
              <div><span className="tiny">Daily goal</span><b>{t ? t.kcal.toLocaleString("en-GB") : "–"}</b></div>
              <div><span className="tiny">Week total</span><b>{Math.round(week.total.kcal).toLocaleString("en-GB")}</b></div>
            </div>
            <MacroTable avg={week.avg} total={week.total} goal={t} />
            <MicroStrip totals={microTotals(todays)} caption={`${isToday ? "Today" : dayName(day)}: from ${microTotals(todays).withData} of ${todays.length} foods that list them. Scanned packs fill these in.`} />
          </div>
        </section>
      )}
        {!(week.loggedDays > 0 && look.numbers) && <div className="card small">{look.numbers ? "Log a few days of food and your week shows here: averages, where your calories come from and protein through the day." : `${coachName} sees how your week went from your ${look.portions ? "hand portions" : "meal photos"}.`}</div>}
      </>}
      {recipe && <RecipeSheet r={recipe} canFavourite foodNotes={s.intake?.answers.foodNotes ?? ""} onClose={() => setRecipe(null)}
        onAddToList={() => { shop.addRecipe(recipe.id); say?.(`${recipe.name} added to your shopping list`); }} action={{
        label: `Log to ${MEALS.find((m) => m.key === recipe.meal)?.label.toLowerCase()}${isToday ? "" : `, ${dayName(day)}`}`,
        run: () => { const i = planItemFromRecipe(recipe); store.addFood({ id: crypto.randomUUID(), day, meal: recipe.meal, name: i.name, kcal: i.kcal, proteinG: i.proteinG, carbsG: i.carbsG, fatG: i.fatG }); },
      }} />}

    </>
  );
}

/** One stacked bar: the share of calories from protein, carbs and fat. */
/** Type a meal in plain words; the foods it finds can be checked, removed, then added in one go. */
function DescribeMeal({ text, setText, mealLabel, onAdd }: { text: string; setText: (v: string) => void; mealLabel: string; onAdd: (items: MealItem[]) => void }) {
  const [dropped, setDropped] = useState<number[]>([]);
  const parsed = parseMeal(text, FOODS);
  // Say it instead of typing: what's heard is added to the box, then read like typed words.
  const mic = useDictation((heard) => { setText(text.trim() ? `${text.trim()}, ${heard}` : heard); setDropped([]); });
  const items = parsed.items.filter((_, i) => !dropped.includes(i));
  const total = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, p: a.p + i.proteinG, c: a.c + i.carbsG, f: a.f + i.fatG }), { kcal: 0, p: 0, c: 0, f: 0 });
  const r = (v: number) => Math.round(v);
  return (
    <div className="stack nut-say" style={{ gap: 10 }}>
      <div className="nut-say-box">
        <textarea id="mealtext" className="field" rows={2} maxLength={400} placeholder={mic.supported ? "Type or tap the mic: 2 eggs, 2 slices of toast and a banana" : "e.g. 2 eggs, 2 slices of toast and a banana"} value={text}
          onChange={(e) => { setText(e.target.value); setDropped([]); }} />
        {mic.supported && <button type="button" className={`nut-mic${mic.listening ? " on" : ""}`} aria-pressed={mic.listening} aria-label={mic.listening ? "Stop listening" : "Say what you ate"} onClick={mic.toggle}><Icons.mic width={18} height={18} /></button>}
      </div>
      {mic.listening && <div className="tiny" role="status">{mic.heard ? `“${mic.heard}”` : "Listening… say what you ate"}</div>}
      {mic.error && <div className="tiny" style={{ color: "var(--warn)" }}>{mic.error}</div>}
      {parsed.items.length > 0 && (
        <div className="card flat list">
          {parsed.items.map((i, n) => dropped.includes(n) ? null : (
            <div key={`${n}-${i.food.id}`} className="li nut-say-item">
              <div className="grow"><div className="h3">{i.name}</div><div className="tiny num">{i.kcal} kcal · P {i.proteinG} · C {i.carbsG} · F {i.fatG}</div>{i.guess && <div className="tiny" style={{ color: "var(--warn)" }}>Best guess for “{i.text}”</div>}</div>
              <button className="iconbtn" aria-label={`Remove ${i.name}`} onClick={() => setDropped([...dropped, n])}><Icons.close width={16} height={16} /></button>
            </div>
          ))}
        </div>
      )}
      {parsed.unmatched.length > 0 && <div className="tiny" style={{ color: "var(--warn)" }}>Not found: {parsed.unmatched.join(", ")}. Try Search or quick add.</div>}
      {items.length > 0 && <div className="tiny">Typical values. Total <b className="num" style={{ color: "var(--text)" }}>{r(total.kcal)} kcal</b> · <span className="num">P {r(total.p)} · C {r(total.c)} · F {r(total.f)}</span></div>}
      <button className="btn act block" disabled={!items.length} onClick={() => onAdd(items)}>{items.length > 1 ? `Add ${items.length} foods to ${mealLabel}` : `Add to ${mealLabel}`}</button>
    </div>
  );
}

function SplitBar({ label, s, muted = false }: { label: string; s: { protein: number; carbs: number; fat: number }; muted?: boolean }) {
  return (
    <div className="nut-split">
      <span className="tiny">{label}</span>
      <div className="nut-split-bar" style={muted ? { opacity: 0.55 } : undefined} role="img" aria-label={`${label}: protein ${s.protein}%, carbs ${s.carbs}%, fat ${s.fat}%`}>
        <i style={{ flexGrow: s.protein, background: "var(--viz-1)" }}>{s.protein >= 12 && `${s.protein}%`}</i>
        <i style={{ flexGrow: s.carbs, background: "var(--act)" }}>{s.carbs >= 12 && `${s.carbs}%`}</i>
        <i style={{ flexGrow: s.fat, background: "var(--viz-3)" }}>{s.fat >= 12 && `${s.fat}%`}</i>
      </div>
    </div>
  );
}

/** Choose how much before adding: portions in half steps, or grams when the portion weight is known. Macros update as you go. */
function AmountPicker({ food, mealLabel, onAdd, onCancel }: { food: Food; mealLabel: string; onAdd: (portions: number) => void; onCancel: () => void }) {
  // Grams and ml, or ounces and fl oz for someone using lb.
  const { weight } = useUnits();
  const metric = / ml\b/.test(food.name) ? "ml" : "g";
  const shown = (g: number) => String(foodAmount(g, metric, weight).value);
  const unit = foodAmount(0, metric, weight).unit;
  const [portions, setPortions] = useState(1);
  const [grams, setGrams] = useState(food.grams ? shown(food.grams) : "");
  const set = (p: number) => { const v = Math.max(0.25, Math.min(10, Math.round(p * 4) / 4)); setPortions(v); if (food.grams) setGrams(shown(food.grams * v)); };
  const fromGrams = (txt: string) => { setGrams(txt); const n = parseNumber(txt); const g = n === null ? null : foodAmountToMetric(n, metric, weight); if (food.grams && g !== null && g > 0) setPortions(Math.min(20, g / food.grams)); };
  const m = scalePortion({ kcal: food.kcal, proteinG: food.protein, carbsG: food.carbs, fatG: food.fat }, portions);
  return (
    <div className="card nut-amount">
      <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">{food.name}</h3><button className="iconbtn" aria-label="Cancel" onClick={onCancel}><Icons.close width={16} height={16} /></button></div>
      <div className="nut-amount-row">
        <div className="nut-step" role="group" aria-label="Portions">
          <button type="button" aria-label="Less" onClick={() => set(portions - 0.5)}>−</button>
          <b className="num">{Number.isInteger(portions) ? portions : portions.toFixed(2).replace(/0$/, "")}</b>
          <button type="button" aria-label="More" onClick={() => set(portions + 0.5)}>+</button>
        </div>
        <span className="tiny">portion{portions === 1 ? "" : "s"}</span>
        {food.grams ? <label className="tiny nut-grams">or <input className="field num" inputMode="decimal" value={grams} onChange={(e) => fromGrams(e.target.value)} aria-label={`Amount in ${unit}`} /> {unit}</label> : null}
      </div>
      <FoodGrade food={food} />
      <div className="nut-amount-macros num">
        <span><b>{m.kcal}</b> kcal</span><span>P <b>{m.proteinG}</b></span><span>C <b>{m.carbsG}</b></span><span>F <b>{m.fatG}</b></span>
      </div>
      <button className="btn act block" onClick={() => onAdd(portions)}>Add to {mealLabel}</button>
    </div>
  );
}
