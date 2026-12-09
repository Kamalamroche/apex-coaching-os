import { dashBody, dashBodyLine, dashClip, dashLine, dashLooks, dashMood, dashShareLine, dashWornLook, type DashLookId, type Ring } from "@apex/core";
import { DashFill, DashPage, DashStage, dashLookSrc, drawDashCard } from "@apex/ui";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useAppInfo } from "./AppContext";
import { useLaurels } from "./RewardParts";
import { shareCards, siteName } from "./shareImage";

/* Dash on the client app: Today's card and page, and the water fill. Words and rules live in core/dash.ts. */

const LOOK_KEY = "apex.dash.look";
const readLook = () => { try { return localStorage.getItem(LOOK_KEY); } catch { return null; } };

/** Dash on Today, following today's rings and the streak. */
export function TodayDash({ rings, streakDays, clientName, say }: { rings: Ring[]; streakDays: number; clientName: string; say?: (m: string) => void }) {
  const { coachName } = useAppInfo();
  const { state } = useLaurels();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(readLook);
  const mood = dashMood(rings, new Date().getHours());
  const body = dashBody(streakDays);
  const clip = dashClip(mood, body);
  const line = dashLine(mood, rings);
  const bodyLine = dashBodyLine(streakDays);
  const worn = dashWornLook(state.workouts, picked);
  const wear = (id: DashLookId) => {
    setPicked(id);
    try { localStorage.setItem(LOOK_KEY, id); } catch { /* private mode: still worn for this visit */ }
  };
  const share = async () => {
    const text = dashShareLine(mood);
    const card = await drawDashCard({ picture: dashLookSrc(worn), line: text, name: clientName.split(" ")[0] ?? clientName, coach: coachName, site: siteName() });
    const msg = await shareCards([card], "dash-and-me", `${text} Trained by ${coachName} on APEX.`);
    if (msg) say?.(msg);
  };
  return (
    <>
      <DashStage clip={clip} mood={mood} line={line} bodyLine={bodyLine} onOpen={() => setOpen(true)} />
      {open && createPortal(
        <DashPage clip={clip} line={line} body={body} bodyLine={bodyLine} looks={dashLooks(state.workouts)} worn={worn} onWear={wear} onShare={() => void share()} onBack={() => setOpen(false)} />,
        document.body,
      )}
    </>
  );
}

/** Water: Dash fills up with colour as the client drinks. */
export function WaterDash({ pct, total, goal }: { pct: number; total: number; goal: number }) {
  const left = Math.max(0, goal - total);
  return (
    <div className="dash-water">
      <DashFill pct={pct} label={`Dash is ${Math.round(Math.min(1, pct) * 100)}% full of water`} />
      <div>
        <span className="eyebrow">Fill Dash</span>
        <p className="h3" style={{ margin: "6px 0 2px" }}>{left ? "Every drink fills her up." : "Dash is full. Goal reached."}</p>
        <p className="small" style={{ margin: 0 }}>{left ? `${left.toLocaleString("en-GB")} ml to go. By tonight she's a full-colour picture of your day.` : "Same again tomorrow and she stays bright."}</p>
      </div>
    </div>
  );
}
