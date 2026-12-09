import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { RARITY_NAMES, type DashQuest, type DashRace, type DashReward } from "@apex/core";
import { DashClip, dashLookSrc } from "./dash";
import { dashFx } from "./drinkSound";
import { Icons } from "./icons";
import { Celebrate } from "./motion";
import "./dashQuest.css";

/* Dash's challenges (9 Dec 2026): the daily quest card with its mystery box, the box opening, and the race track
   on the coach's challenges. Words and odds live in core dashQuest.ts. Art: /home/box.webp, /home/box-open.webp. */

const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const rewardArt = (r: DashReward) => (r.kind === "kit" ? dashLookSrc(`kit-${r.id}`) : `/dash/${r.clip}.webp`);

export type BoxState = "locked" | "ready" | "opened";

/** Today's quest from the coach's plan, and the box it unlocks. */
export function QuestCard({ quest, box, reward, collection, onOpenBox, onSeeReward }: {
  quest: DashQuest; box: BoxState; reward?: DashReward | null; collection: string;
  onOpenBox: () => void; onSeeReward: () => void;
}) {
  const pct = Math.round(quest.progress * 100);
  return (
    <section className={`dq-card ${box}`} aria-label="Dash's quest">
      <div className="dq-copy">
        <span className="eyebrow">Dash's quest · today</span>
        <b className="dq-title">{quest.title}</b>
        <div className="dq-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={quest.title}><i style={{ width: `${pct}%` }} /></div>
        <small className="num">{quest.done && !quest.detail.startsWith("Done") ? "Done · " : ""}{quest.detail} · {collection}</small>
      </div>
      {box === "opened" && reward ? (
        <button className="dq-prize" onClick={onSeeReward} aria-label={`Today's reward: ${reward.name}. See Dash's wardrobe`}>
          <img src={rewardArt(reward)} alt="" />
          <span className={`dq-rarity ${reward.rarity}`}>{RARITY_NAMES[reward.rarity]}</span>
        </button>
      ) : (
        <button className={`dq-box ${box}`} onClick={box === "ready" ? onOpenBox : undefined} disabled={box !== "ready"}
          aria-label={box === "ready" ? "Open today's mystery box" : "Mystery box: finish the quest to open it"}>
          <img src="/home/box.webp" alt="" />
          {box === "ready" ? <span className="dq-open">Open</span> : <span className="dq-lock" aria-hidden><Icons.lock width={12} height={12} /></span>}
        </button>
      )}
    </section>
  );
}

/** The box opening: three taps to shake it open, a burst, and the reward rises out. */
export function BoxReveal({ reward, isNew, fresh, onClose, onWear, onPost, onShare }: {
  reward: DashReward; isNew: boolean; onClose: () => void; onWear?: () => void;
  /** From this month's drop. */
  fresh?: boolean;
  /** Post the find to the coach's team feed. */
  onPost?: () => void;
  /** Share a "Dash and I" card with the find. */
  onShare?: () => void;
}) {
  const [taps, setTaps] = useState(0);
  const open = taps >= 3;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    if (!open) return;
    dashFx("cheer");
    buzz(reward.rarity === "common" ? 40 : 90);
  }, [open, reward.rarity]);
  const tap = () => {
    if (open) return;
    dashFx(taps < 2 ? "pop" : "whoosh");
    buzz(14 + taps * 10);
    setTaps(taps + 1);
  };
  return createPortal(
    <div className={`dq-reveal ${open ? "open" : ""} ${reward.rarity}`} role="dialog" aria-modal="true" aria-label="Mystery box">
      {open && <Celebrate big={reward.rarity !== "common"} />}
      <div className="dq-reveal-in">
        {!open ? (
          <>
            <span className="eyebrow">Quest done</span>
            <h2 className="h1">Dash found a box</h2>
            <button className={`dq-big-box t${taps}`} onClick={tap} aria-label={`Tap the box to open it (${3 - taps} to go)`}>
              <img key={taps} src="/home/box.webp" alt="" />
            </button>
            <p className="small">{["Tap it to open", "Harder!", "One more…"][taps]}</p>
          </>
        ) : (
          <div className="dq-prize-big">
            <img className="dq-box-open" src="/home/box-open.webp" alt="" />
            <div className="dq-reward">
              <span className={`dq-rarity ${reward.rarity}`}>{RARITY_NAMES[reward.rarity]}{fresh ? " · New this month" : isNew ? " · New" : " · Sticker"}</span>
              <div className="dq-reward-art">
                {reward.kind === "move" ? <DashClip clip={reward.clip!} label={`Dash: ${reward.name}`} /> : <img src={rewardArt(reward)} alt="" />}
              </div>
              <b className="dq-reward-name">{reward.name}</b>
              <p className="small">{isNew ? reward.line : "Dash has this one already, so it's a sticker for your \"Dash and I\" card."}</p>
              <div className="dq-actions">
                {reward.kind === "kit" && onWear && <button className="btn act" onClick={onWear}>Dress Dash</button>}
                <button className={`btn ${reward.kind === "kit" && onWear ? "sec" : "act"}`} onClick={onClose}>{reward.kind === "move" ? "Love it" : "Later"}</button>
              </div>
              {(onPost || onShare) && (
                <div className="dq-share">
                  {onPost && <button className="link" onClick={onPost}><Icons.clients width={15} height={15} /> Post to the team</button>}
                  {onShare && <button className="link" onClick={onShare}><Icons.share width={15} height={15} /> Share card</button>}
                </div>
              )}
            </div>
          </div>
        )}
        {!open && <button className="link dq-skip" onClick={() => setTaps(3)}>Open it now</button>}
      </div>
    </div>,
    document.body,
  );
}

/** Dash running the coach's challenge alongside the client: start, lane lines, the finish flag, and whoever is ahead. */
export function RaceTrack({ race, label, onPost }: { race: DashRace; label: string; onPost?: () => void }) {
  const [shown, setShown] = useState(0);
  // She runs in from the start line each time the card appears.
  useEffect(() => { const t = window.setTimeout(() => setShown(race.pct), 120); return () => window.clearTimeout(t); }, [race.pct]);
  useEffect(() => { if (race.finished) dashFx("cheer"); }, [race.finished]);
  return (
    <div className={`dq-race${race.finished ? " done" : ""}`} aria-label={`${label}: ${race.line}`}>
      <div className="dq-track">
        <span className="dq-lane" aria-hidden />
        <span className="dq-flag" aria-hidden />
        {race.leader !== null && race.leader - race.pct > 0.12 && <span className="dq-leader" style={{ left: `${race.leader * 100}%` }} aria-hidden><i />Leader</span>}
        <span className="dq-runner" style={{ left: `${shown * 100}%` }} aria-hidden>
          <DashClip clip={race.clip} label="Dash" />
        </span>
      </div>
      <small className="dq-race-line">{race.line}</small>
      {race.finished && onPost && <button className="link dq-race-post" onClick={onPost}><Icons.clients width={15} height={15} /> Tell the team</button>}
    </div>
  );
}
