import { MEALS, PLATE_DISHES, PLATE_PARTS, PLATE_SIZES, gradeLine, picksFromGuess, plateChipName, plateItems, plateTotals, NOVA_LABEL, type Food, type Meal, type PlateItem, type PlatePick, type PlateSize } from "@apex/core";
import { Icons, Label } from "@apex/ui";
import { useEffect, useRef, useState } from "react";
import { BarcodeScan } from "../client/screens/BarcodeScan";
import { shrinkPhoto } from "../data/photos";
import { useAppInfo } from "./AppContext";
import { LabelScan } from "./NutritionStyleParts";
import { Brackets } from "./ScanGuides";
export { Brackets };

const mealLabel = (m: Meal) => MEALS.find((x) => x.key === m)?.label ?? m;

export type ScanMode = "plate" | "barcode" | "label";
const MODES: [ScanMode, string][] = [["plate", "Plate"], ["barcode", "Barcode"], ["label", "Label"]];

/** An AI that reads a plate photo into food names and rough grams. Absent until the coach's account has one switched on. */
export type PlateReader = (photo: Blob) => Promise<{ name: string; grams?: number | null }[]>;

/**
 * One scanner for food, like the big calorie apps: a plate photo, a barcode, or a nutrition label.
 * Barcode and label hand back a food for the amount picker; the plate logs straight to the meal.
 */
export function FoodScanner({ start = "plate", meal, onMeal, onFood, onPlate, onQuickAdd, onClose, readPlate }: {
  start?: ScanMode;
  meal: Meal;
  onMeal: (m: Meal) => void;
  onFood: (f: Food) => void;
  onPlate: (items: PlateItem[], photo: Blob | null) => Promise<void> | void;
  onQuickAdd: () => void;
  onClose: () => void;
  readPlate?: PlateReader;
}) {
  const [mode, setMode] = useState<ScanMode>(start);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // The page underneath stays still while the camera is open.
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); html.style.overflow = was; };
  }, [onClose]);
  const next = MEALS[(MEALS.findIndex((m) => m.key === meal) + 1) % MEALS.length]!.key;
  return (
    <div className="fsx dark-scope" role="dialog" aria-modal="true" aria-label="Scan food">
      <header className="fsx-top">
        <button type="button" className="fsx-round" aria-label="Close the scanner" onClick={onClose}><Icons.close width={18} height={18} /></button>
        <b className="fsx-title">Scan food</b>
        <button type="button" className="fsx-meal" aria-label={`Logging to ${mealLabel(meal)}. Tap to change.`} onClick={() => onMeal(next)}>{mealLabel(meal)}<Icons.forward width={14} height={14} /></button>
      </header>
      <div className="fsx-body" key={mode}>
        {mode === "plate" && <PlateScan meal={meal} onMeal={onMeal} onLog={onPlate} readPlate={readPlate} />}
        {mode === "barcode" && <div className="fsx-pad"><BarcodeScan bare onFound={onFood} onQuickAdd={onQuickAdd} onClose={onClose} /></div>}
        {mode === "label" && (
          <div className="fsx-pad stack" style={{ gap: 14 }}>
            <div className="fsx-finder fsx-finder-label" aria-hidden="true"><LabelGuide /><i className="fsx-sweep" /><Brackets /></div>
            <LabelScan bare onFound={onFood} onClose={onClose} />
          </div>
        )}
      </div>
      <nav className="fsx-modes" role="tablist" aria-label="What to scan">
        {MODES.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>
          {k === "plate" ? <Icons.camera width={16} height={16} /> : k === "barcode" ? <Icons.scan width={16} height={16} /> : <Icons.file width={16} height={16} />}{l}
        </button>)}
      </nav>
    </div>
  );
}

/** A drawn nutrition table, as a guide for where the label goes. No real words: just its shape. */
function LabelGuide() {
  return (
    <svg className="fsx-label" viewBox="0 0 160 200" aria-hidden="true">
      <rect x="6" y="6" width="148" height="188" rx="8" fill="none" stroke="currentColor" strokeOpacity=".7" strokeWidth="2" />
      <rect x="18" y="20" width="80" height="10" rx="3" fill="currentColor" fillOpacity=".75" />
      <line x1="18" y1="42" x2="142" y2="42" stroke="currentColor" strokeOpacity=".6" strokeWidth="3" />
      {[58, 78, 98, 118, 138, 158, 176].map((y, i) => (
        <g key={y}>
          <rect x={i % 3 === 2 ? 28 : 18} y={y - 4} width={i % 2 ? 54 : 70} height="7" rx="3" fill="currentColor" fillOpacity=".45" />
          <rect x="112" y={y - 4} width="30" height="7" rx="3" fill="currentColor" fillOpacity=".6" />
          <line x1="18" y1={y + 9} x2="142" y2={y + 9} stroke="currentColor" strokeOpacity=".18" />
        </g>
      ))}
    </svg>
  );
}

const PARTS = [...PLATE_PARTS, { key: "dishes", label: "Whole dish", hand: "one plate", foods: PLATE_DISHES }];

/** Snap the plate, tap what's on it, pick small, medium or large. The photo goes in the log for the coach to see. */
export function PlateScan({ meal, onMeal, onLog, readPlate }: { meal: Meal; onMeal: (m: Meal) => void; onLog: (items: PlateItem[], photo: Blob | null) => Promise<void> | void; readPlate?: PlateReader }) {
  const { mode } = useAppInfo();
  const input = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [part, setPart] = useState(PARTS[0]!.key);
  const [picks, setPicks] = useState<PlatePick[]>([]);
  const [ai, setAi] = useState<{ state: "idle" | "reading" | "done" | "error"; unmatched: string[] }>({ state: "idle", unmatched: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!photo) { setUrl(null); return; }
    const u = URL.createObjectURL(photo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const take = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    try {
      const blob = await shrinkPhoto(file, mode === "demo" ? 480 : 1080);
      setPhoto(blob);
      if (readPlate) {
        setAi({ state: "reading", unmatched: [] });
        try {
          const r = picksFromGuess(await readPlate(blob));
          setPicks((p) => [...p, ...r.picks.filter((x) => !p.some((y) => y.foodId === x.foodId))]);
          setAi({ state: "done", unmatched: r.unmatched });
        } catch { setAi({ state: "error", unmatched: [] }); }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't use that photo.");
    } finally {
      if (input.current) input.current.value = "";
      if (gallery.current) gallery.current.value = "";
    }
  };
  const toggle = (foodId: number) => setPicks((p) => (p.some((x) => x.foodId === foodId) ? p.filter((x) => x.foodId !== foodId) : [...p, { foodId, size: "medium" }]));
  const resize = (foodId: number, size: PlateSize) => setPicks((p) => p.map((x) => (x.foodId === foodId ? { ...x, size } : x)));
  const items = plateItems(picks);
  const total = plateTotals(items);
  const current = PARTS.find((p) => p.key === part)!;
  const log = async () => {
    setBusy(true); setErr(null);
    try { await onLog(items, photo); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };

  return (
    <div className="stack plate" style={{ gap: 12 }}>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void take(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => void take(e.target.files?.[0])} />
      {!photo && !skipped ? (
        <div className="fsx-shoot">
          <div className="fsx-finder" aria-hidden="true">
            <img className="fsx-guide" src="/scan/plate-guide.webp" alt="" />
            <i className="fsx-sweep" />
            <Brackets />
          </div>
          <p className="fsx-hint">{readPlate ? "Fit the whole plate in the frame. We'll suggest what's on it and you check it." : "Fit the whole plate in the frame, then tap what's on it. Your coach sees the photo."}</p>
          <div className="fsx-shutterrow">
            <button type="button" className="fsx-round lg" aria-label="Choose a photo you already took" onClick={() => gallery.current?.click()}><Icons.gallery width={20} height={20} /></button>
            <button type="button" className="fsx-shutter" aria-label="Snap your plate" onClick={() => input.current?.click()}><i /></button>
            <button type="button" className="fsx-round lg" aria-label="No photo, just build the plate" onClick={() => setSkipped(true)}><Icons.edit width={19} height={19} /></button>
          </div>
          <button type="button" className="fsx-skip" onClick={() => setSkipped(true)}>No photo, just build the plate</button>
        </div>
      ) : (
        <div className="fsx-panel stack" style={{ gap: 12 }}>
          {url && (
            <div className="plate-photo">
              <img src={url} alt="Your plate" />
              <button type="button" className="plate-retake" onClick={() => input.current?.click()}><Icons.camera width={14} height={14} /> Retake</button>
              {ai.state === "reading" && <span className="plate-reading" role="status"><span className="scan-dot" />Reading your plate…</span>}
            </div>
          )}
          {ai.state === "done" && <div className="plate-ai small"><Label kind="ai">AI suggestion</Label><span>Ticked what we could see. Check each one and fix the sizes.{ai.unmatched.length ? ` Not in the list: ${ai.unmatched.join(", ")}.` : ""}</span></div>}
          {ai.state === "error" && <div className="tiny" style={{ color: "var(--warn)" }}>Couldn't read the plate this time. Tap what's on it below.</div>}

          <div className="h3" style={{ margin: 0 }}>What's on your plate?</div>
          <div className="chips plate-parts" role="tablist" aria-label="Part of the plate">
            {PARTS.map((p) => {
              const n = picks.filter((x) => p.foods.includes(x.foodId)).length;
              return <button key={p.key} type="button" role="tab" aria-selected={part === p.key} className={`chip${part === p.key ? " on" : ""}`} onClick={() => setPart(p.key)}>{p.label}{n ? <b className="num"> · {n}</b> : null}</button>;
            })}
          </div>
          <div className="plate-foods" role="group" aria-label={current.label}>
            {current.foods.map((id) => {
              const on = picks.some((x) => x.foodId === id);
              return <button key={id} type="button" aria-pressed={on} className={`plate-food${on ? " on" : ""}`} onClick={() => toggle(id)}>{on && <Icons.check width={13} height={13} />}{plateChipName(id)}</button>;
            })}
          </div>
          <div className="tiny">A medium portion of {current.label.toLowerCase()} is about {current.hand}.</div>

          {picks.length > 0 && (
            <div className="card flat list plate-list">
              {picks.map((p, i) => (
                <div key={p.foodId} className="li plate-li">
                  <div className="grow"><div className="small" style={{ color: "var(--text)" }}>{plateChipName(p.foodId)}</div><div className="tiny num">{items[i]?.name.match(/about (\d+ (?:g|ml))$/)?.[1] ?? ""}{items[i]?.name.match(/about \d/) ? " · " : ""}{items[i]?.kcal ?? 0} kcal</div></div>
                  <div className="seg sm plate-size" role="radiogroup" aria-label={`Size of ${plateChipName(p.foodId)}`}>
                    {PLATE_SIZES.map((s) => <button key={s.key} type="button" role="radio" aria-checked={p.size === s.key} className={p.size === s.key ? "on" : ""} onClick={() => resize(p.foodId, s.key)}>{s.label[0]}</button>)}
                  </div>
                  <button type="button" className="iconbtn" aria-label={`Remove ${plateChipName(p.foodId)}`} onClick={() => toggle(p.foodId)}><Icons.close width={14} height={14} /></button>
                </div>
              ))}
            </div>
          )}

          {picks.length > 0 && <PlateTotal total={total} />}
          <div className="chips" role="group" aria-label="Meal">
            {MEALS.map((m) => <button key={m.key} type="button" className={`chip ${meal === m.key ? "on" : ""}`} aria-pressed={meal === m.key} onClick={() => onMeal(m.key)}>{m.label}</button>)}
          </div>
          {err && <div className="tiny" style={{ color: "var(--warn)" }}>{err}</div>}
          <button type="button" className="btn act block" disabled={!picks.length || busy} onClick={() => void log()}>
            {busy ? "Logging…" : picks.length ? `Log ${picks.length} food${picks.length === 1 ? "" : "s"} to ${mealLabel(meal).toLowerCase()}` : "Tap what's on your plate"}
          </button>
          <div className="tiny">Portions by eye are estimates. Close enough is good enough: what matters is logging it.</div>
        </div>
      )}
    </div>
  );
}

/** The plate's total the way the photo apps show it: calories large, then a ring for each macro by its share of calories. */
export function PlateTotal({ total }: { total: { kcal: number; proteinG: number; carbsG: number; fatG: number } }) {
  const kcalOf = { proteinG: total.proteinG * 4, carbsG: total.carbsG * 4, fatG: total.fatG * 9 };
  const sum = kcalOf.proteinG + kcalOf.carbsG + kcalOf.fatG || 1;
  const rings: [keyof typeof kcalOf, string, string][] = [["proteinG", "Protein", "var(--viz-1)"], ["carbsG", "Carbs", "var(--act)"], ["fatG", "Fat", "var(--viz-3)"]];
  return (
    <div className="plate-total2" aria-label={`${total.kcal} kcal: protein ${total.proteinG} g, carbs ${total.carbsG} g, fat ${total.fatG} g`}>
      <div className="pt-kcal"><Icons.flame width={18} height={18} /><b className="num">{total.kcal.toLocaleString("en-GB")}</b><span className="tiny">kcal</span></div>
      <div className="pt-rings">
        {rings.map(([k, l, c]) => {
          const share = kcalOf[k] / sum;
          return (
            <div key={k} className="pt-ring">
              <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="var(--line)" strokeWidth="5" /><circle cx="22" cy="22" r="18" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(2, share * 100)} 100`} transform="rotate(-90 22 22)" /></svg>
              <b className="num">{total[k]}<small>g</small></b>
              <span className="tiny">{l}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Nutri-Score letter and how processed it is, for scanned and searched products. */
export function FoodGrade({ food }: { food: Pick<Food, "grade" | "nova"> }) {
  const line = gradeLine(food.grade ?? null, food.nova ?? null);
  if (!line) return null;
  return (
    <div className="fgrade" aria-label={line}>
      {food.grade && <span className={`fgrade-letter g-${food.grade}`} aria-hidden="true">{food.grade.toUpperCase()}</span>}
      <span className="grow small">{line}</span>
      {food.nova && <span className="tiny fgrade-nova">{NOVA_LABEL[food.nova]}</span>}
      <Label kind="data">Data</Label>
    </div>
  );
}
