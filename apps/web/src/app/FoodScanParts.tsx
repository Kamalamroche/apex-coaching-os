import { MEALS, PLATE_DISHES, PLATE_PARTS, PLATE_SIZES, gradeLine, picksFromGuess, plateChipName, plateItems, plateTotals, NOVA_LABEL, type Food, type Meal, type PlateItem, type PlatePick, type PlateSize } from "@apex/core";
import { Icons, Label, Sheet } from "@apex/ui";
import { useEffect, useRef, useState } from "react";
import { BarcodeScan } from "../client/screens/BarcodeScan";
import { shrinkPhoto } from "../data/photos";
import { useAppInfo } from "./AppContext";
import { LabelScan } from "./NutritionStyleParts";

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
  return (
    <Sheet label="Scan food" onClose={onClose}>
      <div className="stack fs-sheet" style={{ gap: 12 }}>
        <div className="sect" style={{ marginBottom: 0 }}><h2 className="h2">Scan food</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icons.close width={16} height={16} /></button></div>
        <div className="seg fs-modes" role="tablist" aria-label="What to scan">
          {MODES.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>
            {k === "plate" ? <Icons.camera width={15} height={15} /> : k === "barcode" ? <Icons.scan width={15} height={15} /> : <Icons.file width={15} height={15} />}{l}
          </button>)}
        </div>
        {mode === "plate" && <PlateScan meal={meal} onMeal={onMeal} onLog={onPlate} readPlate={readPlate} />}
        {mode === "barcode" && <BarcodeScan bare onFound={onFood} onQuickAdd={onQuickAdd} onClose={onClose} />}
        {mode === "label" && <LabelScan bare onFound={onFood} onClose={onClose} />}
      </div>
    </Sheet>
  );
}

const PARTS = [...PLATE_PARTS, { key: "dishes", label: "Whole dish", hand: "one plate", foods: PLATE_DISHES }];

/** Snap the plate, tap what's on it, pick small, medium or large. The photo goes in the log for the coach to see. */
export function PlateScan({ meal, onMeal, onLog, readPlate }: { meal: Meal; onMeal: (m: Meal) => void; onLog: (items: PlateItem[], photo: Blob | null) => Promise<void> | void; readPlate?: PlateReader }) {
  const { mode } = useAppInfo();
  const input = useRef<HTMLInputElement>(null);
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
      {!photo && !skipped ? (
        <div className="plate-start">
          <button type="button" className="plate-snap" onClick={() => input.current?.click()}>
            <span className="plate-ring" aria-hidden="true"><Icons.camera width={28} height={28} /></span>
            <b>Snap your plate</b>
            <span className="tiny">{readPlate ? "We'll suggest what's on it. You check it before it's logged." : "Then tap what's on it. Your coach sees the photo with the meal."}</span>
          </button>
          <button type="button" className="link" onClick={() => setSkipped(true)}>No photo, just build the plate</button>
        </div>
      ) : (
        <>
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

          {picks.length > 0 && (
            <div className="plate-total">
              <div><b className="num">{total.kcal}</b><span className="tiny">kcal</span></div>
              <div><b className="num">{total.proteinG}</b><span className="tiny">Protein g</span></div>
              <div><b className="num">{total.carbsG}</b><span className="tiny">Carbs g</span></div>
              <div><b className="num">{total.fatG}</b><span className="tiny">Fat g</span></div>
            </div>
          )}
          <div className="chips" role="group" aria-label="Meal">
            {MEALS.map((m) => <button key={m.key} type="button" className={`chip ${meal === m.key ? "on" : ""}`} aria-pressed={meal === m.key} onClick={() => onMeal(m.key)}>{m.label}</button>)}
          </div>
          {err && <div className="tiny" style={{ color: "var(--warn)" }}>{err}</div>}
          <button type="button" className="btn act block" disabled={!picks.length || busy} onClick={() => void log()}>
            {busy ? "Logging…" : picks.length ? `Log ${picks.length} food${picks.length === 1 ? "" : "s"} to ${mealLabel(meal).toLowerCase()}` : "Tap what's on your plate"}
          </button>
          <div className="tiny">Portions by eye are estimates. Close enough is good enough: what matters is logging it.</div>
        </>
      )}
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
