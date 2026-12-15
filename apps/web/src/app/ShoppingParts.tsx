import { formatPence, planCost, recipeById, shoppingList, shoppingText, type MealPlan, type ShoppingLine } from "@apex/core";
import { Icons, Label } from "@apex/ui";
import { useState } from "react";
import { useCoachRecipes } from "../data/coachRecipes";
import { useShopping } from "../data/shopping";
import { NutBanner, aisleLook } from "./NutritionLookParts";

const NO_PLAN: MealPlan = { days: [], note: "", updatedAt: "" };

/**
 * The client's shopping list, as its own tab: the coach's meal plan, recipes the client added from Recipes, and
 * anything typed by hand, added up and sorted by supermarket aisle. Ticked items drop into the basket at the bottom.
 */
export function ShoppingTab({ plan, coachName, onRecipes }: { plan: MealPlan | null; coachName: string; onRecipes: () => void }) {
  const { s, update, addMine, toggle } = useShopping();
  const { recipes: coach } = useCoachRecipes();
  const [typed, setTyped] = useState("");
  const [shared, setShared] = useState<string | null>(null);
  const hasPlan = !!plan && plan.days.length > 0;
  const usePlan = hasPlan && s.plan;
  const lines: ShoppingLine[] = [
    ...shoppingList(usePlan ? plan! : NO_PLAN, s.days, coach, { people: s.people, recipes: s.recipes }),
    ...s.mine.map((m) => ({ key: m.key, name: m.name, group: m.group, amount: "" })),
  ];
  const left = lines.filter((l) => !s.got.includes(l.key));
  const basket = lines.filter((l) => s.got.includes(l.key));
  const groups = [...new Set(left.map((l) => l.group))];
  const cost = usePlan ? planCost(plan!, s.days, coach) : { pence: 0, unpriced: 0 };
  const share = async () => {
    const text = shoppingText(lines, s.got);
    try {
      if (navigator.share) { await navigator.share({ title: "Shopping list", text }); return; }
      await navigator.clipboard.writeText(text);
      setShared("Copied. Paste it into Notes or a message.");
    } catch { /* closed the share sheet */ }
  };
  const add = () => { addMine(typed); setTyped(""); };

  return (
    <section className="shop stack" aria-label="Shopping list">
      <NutBanner src="/food-banners/list.webp" title="Shopping" caption={left.length ? `${left.length} to get` : lines.length ? "All in the basket" : "Your list"}>
        <div className="nb-actions">
          {lines.length > 0 && <span className="shop-ring" aria-label={`${basket.length} of ${lines.length} in the basket`}>
            <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" strokeWidth="3.5" /><circle cx="18" cy="18" r="15" fill="none" stroke="var(--good)" strokeWidth="3.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(1, (lines.length ? basket.length / lines.length : 0) * 100)} 100`} transform="rotate(-90 18 18)" /></svg>
            <b className="num">{basket.length}/{lines.length}</b>
          </span>}
          {lines.length > 0 && <button type="button" className="nb-btn" onClick={() => void share()}><Icons.share width={15} height={15} /> Share</button>}
        </div>
      </NutBanner>
      {shared && <div className="tiny" role="status">{shared}</div>}

      <form className="row shop-add" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="field" style={{ flex: 1 }} placeholder="Add an item, e.g. bananas" maxLength={60} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Add an item" />
        <button className="btn act" type="submit" disabled={!typed.trim()}><Icons.plus width={16} height={16} /> Add</button>
      </form>

      <div className="card stack shop-opts" style={{ gap: 10 }}>
        {hasPlan && (
          <label className="row small shop-plan" style={{ gap: 10 }}>
            <input type="checkbox" checked={s.plan} onChange={(e) => update((x) => ({ ...x, plan: e.target.checked }))} />
            <span className="grow">{coachName}'s meal plan</span>
            <Label kind="dec">Coach decision</Label>
          </label>
        )}
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          {usePlan && <div className="seg sm" role="radiogroup" aria-label="How many days">
            {[3, 7].map((d) => <button key={d} type="button" role="radio" aria-checked={s.days === d} className={s.days === d ? "on" : ""} onClick={() => update((x) => ({ ...x, days: d }))}>{d} days</button>)}
          </div>}
          <div className="shop-people" role="group" aria-label="People">
            <button type="button" className="iconbtn" aria-label="Fewer people" disabled={s.people <= 1} onClick={() => update((x) => ({ ...x, people: x.people - 1 }))}>−</button>
            <span className="small"><b className="num">{s.people}</b> {s.people === 1 ? "person" : "people"}</span>
            <button type="button" className="iconbtn" aria-label="More people" disabled={s.people >= 6} onClick={() => update((x) => ({ ...x, people: x.people + 1 }))}>+</button>
          </div>
        </div>
        {s.recipes.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <span className="tiny caps">Recipes you added</span>
            {s.recipes.map((r) => {
              const rec = recipeById(r.id, coach);
              if (!rec) return null;
              return (
                <div key={r.id} className="shop-recipe">
                  <span className="grow small">{rec.name}</span>
                  <button type="button" className="iconbtn" aria-label={`Cook ${rec.name} fewer times`} onClick={() => update((x) => ({ ...x, recipes: x.recipes.flatMap((y) => (y.id !== r.id ? [y] : y.servings > 1 ? [{ ...y, servings: y.servings - 1 }] : [])) }))}>{r.servings > 1 ? "−" : <Icons.close width={14} height={14} />}</button>
                  <span className="num small">× {r.servings}</span>
                  <button type="button" className="iconbtn" aria-label={`Cook ${rec.name} more times`} onClick={() => update((x) => ({ ...x, recipes: x.recipes.map((y) => (y.id === r.id ? { ...y, servings: Math.min(20, y.servings + 1) } : y)) }))}>+</button>
                </div>
              );
            })}
          </div>
        )}
        <button type="button" className="link" style={{ alignSelf: "flex-start" }} onClick={onRecipes}>+ Add a recipe's ingredients</button>
      </div>

      {cost.pence > 0 && <div className="shop-cost"><span className="shop-cost-ic" aria-hidden="true"><Icons.basket width={20} height={20} /></span><span className="grow"><span className="tiny">Estimated cost of the plan</span><span className="tiny">Supermarket own-brand prices, so yours may differ.</span></span><b className="num">{formatPence(cost.pence * s.people)}</b></div>}

      {!lines.length && <div className="card small">{hasPlan ? "Tick the meal plan above, " : ""}Add recipes from the Recipes tab or type what you need. Everything is sorted by aisle for you.</div>}

      {groups.map((g) => {
        const look = aisleLook(g);
        const items = left.filter((l) => l.group === g);
        return (
          <section key={g} className="shop-aisle" style={{ ["--tone" as string]: look.tone }}>
            <div className="shop-aisle-head"><span className="shop-aisle-ic" aria-hidden="true">{look.icon}</span><h3 className="h3">{g}</h3><span className="tiny num">{items.length}</span></div>
            <div className="shop-items">
              {items.map((l) => (
                <label key={l.key} className="shop-li">
                  <input type="checkbox" checked={false} onChange={() => toggle(l.key)} />
                  <span className="grow">{l.name}</span>{l.amount && <span className="num small shop-amt">{l.amount}</span>}
                  {l.key.startsWith("m") && <button type="button" className="iconbtn" aria-label={`Remove ${l.name}`} onClick={(e) => { e.preventDefault(); update((x) => ({ ...x, mine: x.mine.filter((m) => m.key !== l.key) })); }}><Icons.close width={14} height={14} /></button>}
                </label>
              ))}
            </div>
          </section>
        );
      })}

      {basket.length > 0 && (
        <details className="shop-basket">
          <summary className="small"><Icons.check width={15} height={15} /> In the basket · <span className="num">{basket.length}</span></summary>
          <div className="shop-items">
            {basket.map((l) => (
              <label key={l.key} className="shop-li got">
                <input type="checkbox" checked onChange={() => toggle(l.key)} />
                <span className="grow">{l.name}</span>{l.amount && <span className="num small">{l.amount}</span>}
              </label>
            ))}
          </div>
          <div className="row" style={{ gap: 12, marginTop: 8 }}>
            <button type="button" className="link" onClick={() => update((x) => ({ ...x, got: [] }))}>Put everything back</button>
            <button type="button" className="link" onClick={() => update((x) => ({ ...x, mine: x.mine.filter((m) => !x.got.includes(m.key)), recipes: [], got: [] }))}>Finished shopping: clear</button>
          </div>
        </details>
      )}
    </section>
  );
}
