import { TEAM_TITLE_MAX, scheduleLabel, scheduleProblem } from "@apex/core";
import { BackLink, EffortBoard, Label, TeamFeed, TeamHero } from "@apex/ui";
import { useState } from "react";
import { TeamStatus, useTeam } from "../../app/TeamParts";
import { effortWeekLabel, useTeamApi } from "../../data/team";

/** Coach: post a note to the team, cheer posts on, remove anything that shouldn't be there, see the week's effort. */
export function CoachTeam({ onBack, say }: { onBack: () => void; say: (m: string) => void }) {
  const api = useTeamApi();
  const data = useTeam(api);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Post later: a local date and time from the picker, empty when posting now.
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  if (!api) return null;
  const act = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await fn(); say(done); } catch (e) { say(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
    await data.reload();
  };
  const left = TEAM_TITLE_MAX - note.trim().length;
  const postAt = later && when ? new Date(when).toISOString() : undefined;
  const whenProblem = later ? (when ? scheduleProblem(postAt!, new Date()) : "Pick a day and time.") : null;
  const scheduled = data.status === "ready" ? data.posts.filter((p) => p.scheduled).sort((a, b) => a.at.localeCompare(b.at)) : [];
  const posted = data.status === "ready" ? data.posts.filter((p) => !p.scheduled) : [];
  return (
    <>
      <BackLink onClick={onBack}>Messages</BackLink>
      <TeamHero
        eyebrow={effortWeekLabel()}
        title="Your team"
        pills={data.status === "ready" ? [{ icon: "clients", text: `${data.effort.length} joined` }, { icon: "train", text: `${data.effort.reduce((a, l) => a + l.workouts, 0)} workouts` }, { icon: "five", text: `${data.posts.reduce((a, p) => a + p.fives, 0)} high fives` }] : []}
      />
      <TeamStatus data={data} />
      {data.status === "ready" && (
        <>
          <section className="card stack">
            <div className="sect" style={{ marginBottom: 0 }}><h3 className="h3">Note to the team</h3><span className="tiny num" style={left < 0 ? { color: "var(--crit)" } : undefined}>{left}</span></div>
            <textarea className="field" rows={2} placeholder="Big week, team. Rest well this weekend." value={note} onChange={(e) => setNote(e.target.value)} />
            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input type="checkbox" role="switch" checked={later} onChange={(e) => setLater(e.target.checked)} aria-label="Post later" />
              <span className="small">Post later</span>
              {later && <input className="field" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Day and time to post" style={{ flex: 1, minWidth: 0 }} />}
            </label>
            {later && whenProblem && when && <div className="tiny" style={{ color: "var(--crit)" }}>{whenProblem}</div>}
            <button className="btn act block" disabled={busy || !note.trim() || left < 0 || !!whenProblem} onClick={() => void act(async () => { await api.post({ kind: "note", title: note, detail: null, ...(postAt ? { postAt } : {}) }); setNote(""); setLater(false); setWhen(""); }, postAt ? `Scheduled for ${scheduleLabel(postAt)}` : "Posted to the team")}>{later ? "Schedule note" : "Post note"}</button>
            <div className="tiny">Clients join from More, then Team. They choose what to post; the board counts workouts and minutes only.</div>
          </section>
          <EffortBoard lines={data.effort} week={effortWeekLabel()} limit={20} />
          {scheduled.length > 0 && (
            <section className="card flat list" aria-label="Scheduled notes">
              <div className="li"><span className="grow h3">Scheduled</span><span className="tiny">Only you see these until they go out</span></div>
              {scheduled.map((p) => (
                <div key={p.id} className="li">
                  <span className="grow"><span className="h3" style={{ display: "block" }}>{p.title}</span><span className="tiny">{scheduleLabel(p.at)}</span></span>
                  <Label kind="dec">Coach decision</Label>
                  <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm("Cancel this scheduled note?")) void act(() => api.remove(p.id), "Scheduled note cancelled"); }}>Cancel</button>
                </div>
              ))}
            </section>
          )}
          <div className="sect" style={{ marginBottom: 0 }}><h2 className="h3">Latest</h2></div>
          {posted.length ? (
            <TeamFeed posts={posted} onFive={data.five} onRemove={(p) => { if (window.confirm(`Remove ${p.author}'s post?`)) void act(() => api.remove(p.id), "Post removed"); }} />
          ) : (
            <div className="card small">No posts yet. Post a note to get things going.</div>
          )}
        </>
      )}
    </>
  );
}
