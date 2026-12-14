import { BarChart } from "./BarChart";

/* Week views for nutrition, shared by the client's food log and the coach's panel. Plain SVG and tokens. */

const dayLetter = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "narrow" });

/**
 * Seven bars, Monday to Sunday: calories eaten each day against a dashed goal line. The chosen day is solid;
 * tap a bar to choose it. Days with nothing logged show a short empty stub. Bars rise when it opens.
 */
export function WeekFuel({ days, goal, selected, onSelect }: {
  days: { day: string; kcal: number; logged: boolean }[];
  goal: number | null;
  selected?: string;
  onSelect?: (day: string) => void;
}) {
  const logged = days.filter((d) => d.logged);
  const at = Math.max(0, selected ? days.findIndex((d) => d.day === selected) : days.length - 1);
  const avg = logged.length > 1 ? logged.reduce((x, d) => x + d.kcal, 0) / logged.length : null;
  const chosen = days[at];
  const kcal = (v: number) => Math.round(v).toLocaleString("en-GB");
  return (
    <BarChart label={`Calories each day this week${goal ? ` against a ${goal} kcal goal` : ""}`} height={164}
      selected={at} onSelect={(i) => onSelect?.(days[i]!.day)}
      format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : `${Math.round(v)}`)}
      target={goal ? { value: goal, text: `GOAL ${kcal(goal)}` } : null}
      avg={goal ? null : avg}
      callout={chosen?.logged ? `${kcal(chosen.kcal)} kcal` : "Nothing logged"}
      bars={days.map((d) => ({ key: d.day, label: dayLetter(d.day), segments: [{ value: d.logged ? d.kcal : 0, colour: "var(--act)" }] }))} />
  );
}

/** Average a day, the week's total and the goal for each macro, in one small table. */
export function MacroTable({ avg, total, goal }: {
  avg: { proteinG: number; carbsG: number; fatG: number };
  total: { proteinG: number; carbsG: number; fatG: number };
  goal: { proteinG: number; carbsG: number; fatG: number } | null;
}) {
  const rows = [["Protein", "proteinG", "var(--viz-1)"], ["Carbs", "carbsG", "var(--act)"], ["Fat", "fatG", "var(--viz-3)"]] as const;
  return (
    <table className="mtab">
      <thead><tr><th /><th>Avg a day</th><th>Week</th><th>Goal</th></tr></thead>
      <tbody>
        {rows.map(([label, k, c]) => (
          <tr key={k}>
            <th scope="row"><i style={{ background: c }} />{label}</th>
            <td className="num">{Math.round(avg[k])} g</td>
            <td className="num">{Math.round(total[k]).toLocaleString("en-GB")} g</td>
            <td className="num">{goal ? `${goal[k]} g` : "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
