import { VOICE_MIN_SECONDS, draftReply, quoteLine, readComment, readQuote, voiceClock, withQuote, type Message, type ReplyDraft } from "@apex/core";
import { useApexState } from "@apex/core/react";
import { CommentTag, Icons, Label, SwipeRow, SwipeTip, VoiceNote } from "@apex/ui";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../data/StoreContext";
import type { RepliesApi } from "../data/savedReplies";
import { SavedReplies } from "./SavedReplies";
import { canRecord, useVoiceRecorder } from "./voice";

/** The coach–client message thread. `me` decides which side the bubbles sit on and who sends.
    Both sides can send voice notes; the coach also gets saved replies when `replies` is given. */
export function Thread({ me, to, replies, say }: { me: Message["from"]; to: string; replies?: RepliesApi; say?: (m: string) => void }) {
  const store = useStore();
  const { messages } = useApexState(store);
  const [text, setText] = useState("");
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState<ReplyDraft | null>(null);
  /** The message being answered after a swipe (or a long press on the Reply button). */
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  const tell = (m: string) => (say ? say(m) : alert(m));
  const send = () => {
    const t = text.trim();
    if (!t) return;
    store.sendMessage(me, replyTo ? withQuote(replyTo, t) : t);
    setText("");
    setReplyTo(null);
  };
  const voice = useVoiceRecorder((audio, seconds) => {
    if (seconds < VOICE_MIN_SECONDS) { tell("Hold on a little longer to record"); return; }
    if (!store.sendVoice) return;
    setSending(true);
    store.sendVoice(me, audio, seconds).catch((e: unknown) => tell(e instanceof Error ? e.message : "Couldn't send the voice note")).finally(() => setSending(false));
  });
  const record = () => voice.start().catch(() => tell("Allow the microphone for this site to send voice notes"));
  const voiceOn = !!store.sendVoice && canRecord();
  // Coach: the client's latest words since the coach last wrote, for a first draft the coach edits.
  const last = messages.at(-1);
  const theirLatest = me === "coach" && last?.from === "client" && !last.voice
    ? messages.slice(messages.findLastIndex((m) => m.from === "coach") + 1).filter((m) => !m.voice).map((m) => readComment(m.text)?.body ?? m.text).join(" ")
    : "";
  const makeDraft = async () => {
    const saved = replies ? await replies.list().catch(() => []) : [];
    setDraft(draftReply({ message: theirLatest, firstName: to, saved }));
  };
  useEffect(() => { setDraft(null); }, [messages.length]);
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {messages.length === 0 && <div className="small">No messages yet. Say hello to {to}.</div>}
        {messages.length > 1 && <SwipeTip id="chat">Swipe a message right to reply to it.</SwipeTip>}
        {messages.map((m, i) => {
          const mine = m.from === me;
          const plain = m.voice ? "Voice note" : readComment(m.text)?.body || readQuote(m.text)?.body || m.text;
          const pick = () => { setReplyTo(plain); setTimeout(() => box.current?.focus(), 0); };
          return (
            <SwipeRow key={i} className={`tw-row ${mine ? "mine" : "theirs"}`} right={{ label: "Reply", tone: "var(--viz-1)", icon: <Icons.replies />, onAct: pick }}>
              <div className={`msg tw-msg ${mine ? "mine" : "theirs"}`}>
                {m.voice && store.voiceUrl ? (
                  <VoiceNote seconds={m.voice.seconds} mine={mine} load={() => store.voiceUrl!(m.voice!.path)} />
                ) : (() => {
                  // A comment on one exercise from a workout: the exercise and set as a tag, then what they said.
                  const c = readComment(m.text);
                  if (c) return <><CommentTag exercise={c.exercise} set={c.set} voice={c.voice} />{c.body && <div style={{ whiteSpace: "pre-line" }}>{c.body}</div>}</>;
                  const q = readQuote(m.text);
                  return q ? <><div className="tw-quote">{q.quote}</div><div style={{ whiteSpace: "pre-line" }}>{q.body}</div></> : <div style={{ whiteSpace: "pre-line" }}>{m.text}</div>;
                })()}
                <div className="tw-foot"><span>{m.time}</span><button type="button" className="tw-reply" onClick={pick} aria-label="Reply to this message"><Icons.replies width={13} height={13} /></button></div>
              </div>
            </SwipeRow>
          );
        })}
        {sending && <div className="tiny" style={{ alignSelf: "flex-end" }}>Sending voice note…</div>}
        <div ref={end} />
      </div>
      {draft && (
        <div className="card flat stack rd-draft" style={{ gap: 8 }} role="status">
          <div className="row" style={{ gap: 8 }}><Label kind="ai">AI suggestion</Label><span className="tiny grow">{draft.why} Edit it before you send.</span></div>
          <div className="small" style={{ whiteSpace: "pre-line" }}>{draft.text}</div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn act" onClick={() => { setText(draft.text); setDraft(null); setTimeout(() => box.current?.focus(), 0); }}>Use and edit</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>Dismiss</button>
          </div>
        </div>
      )}
      {replyTo && (
        <div className="tw-replying" role="status">
          <Icons.replies width={15} height={15} />
          <span className="grow"><b>Replying to</b> {quoteLine(replyTo, 60)}</span>
          <button type="button" className="iconbtn" aria-label="Cancel the reply" onClick={() => setReplyTo(null)}><Icons.close width={14} height={14} /></button>
        </div>
      )}
      <div className="row tw-compose" style={{ position: "sticky", bottom: "calc(84px + env(safe-area-inset-bottom,0px))" }}>
        {voice.recording ? (
          <div className="vn-rec grow" role="status" aria-live="polite">
            <span className="vn-dot" aria-hidden />
            <span className="grow small">Recording · <span className="num">{voiceClock(voice.seconds)}</span> of 2:00</span>
            <button className="btn ghost" onClick={voice.cancel}>Cancel</button>
            <button className="btn act" onClick={voice.send} aria-label="Send voice note"><Icons.send width={16} height={16} /></button>
          </div>
        ) : (
          <>
            {replies && (
              <button className="iconbtn" aria-label="Saved replies" title="Saved replies" onClick={() => setPicking(true)}><Icons.replies width={18} height={18} /></button>
            )}
            {theirLatest && !text.trim() && (
              <button className="iconbtn" aria-label="Draft a reply" title="Draft a reply" onClick={() => void makeDraft()}><Icons.spark width={18} height={18} /></button>
            )}
            <input ref={box} id="chatbox" className="field" placeholder={`Message ${to}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
            {voiceOn && !text.trim() ? (
              <button className="btn act" onClick={() => void record()} aria-label="Record a voice note" title="Record a voice note" disabled={sending}><Icons.mic width={18} height={18} /></button>
            ) : (
              <button className="btn act" onClick={send} disabled={!text.trim()}>Send</button>
            )}
          </>
        )}
      </div>
      {picking && replies && (
        <SavedReplies api={replies} firstName={to} onClose={() => setPicking(false)} say={tell}
          onPick={(filled) => { setText((t) => (t.trim() ? `${t.trim()} ${filled}` : filled)); setPicking(false); setTimeout(() => box.current?.focus(), 0); }} />
      )}
    </>
  );
}
