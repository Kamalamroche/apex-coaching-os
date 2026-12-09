/* Small sounds and taps for the drinks tracker, made in the browser (Web Audio): no sound files, no packages.
   Picking a drink clinks its glass, adding one pours, and filling Dash plays a short rising chime.
   The client can mute them; the choice is kept on the phone. Vibration works on Android; iPhone browsers ignore it. */

const MUTE_KEY = "apex.drinks.mute";
let ctx: AudioContext | null = null;

export const drinkSoundsMuted = (): boolean => { try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; } };
export const setDrinkSoundsMuted = (muted: boolean) => { try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* private mode */ } };

const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };

function audio(): AudioContext | null {
  if (drinkSoundsMuted()) return null;
  try {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx ??= new A();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(a: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine", glideTo?: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

function fizz(a: AudioContext, at: number, dur: number, gain: number) {
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.15);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 4000;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

/** Picking a drink: a glass clink, a ceramic tap for coffee and tea, a fizz for soda and sparkling. */
export function pickDrinkSound(drink: string) {
  buzz(12);
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  if (drink === "coffee" || drink === "tea") { tone(a, 880, t, 0.12, 0.12, "triangle"); tone(a, 1320, t, 0.08, 0.05); return; }
  tone(a, 2093, t, 0.35, 0.09);
  tone(a, 3136, t, 0.25, 0.05);
  if (drink === "soda" || drink === "sparkling") fizz(a, t + 0.02, 0.45, 0.05);
}

/** Adding a drink: a few soft glugs, more for a bigger drink. */
export function pourSound(ml: number) {
  buzz([18, 40, 18]);
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const glugs = ml >= 400 ? 4 : ml >= 200 ? 3 : 2;
  for (let i = 0; i < glugs; i++) tone(a, 420 - i * 35, t + i * 0.11, 0.09, 0.14, "sine", 220 - i * 20);
}

/** Dash is full: a short rising chime. */
export function fullSound() {
  buzz([30, 50, 30, 50, 80]);
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, f, t + i * 0.09, 0.4, 0.08, "triangle"));
}
