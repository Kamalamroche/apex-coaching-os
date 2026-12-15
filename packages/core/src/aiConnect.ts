import type { Program } from "./types";

// Connect ChatGPT or Claude: the coach makes a personal key, and their AI assistant reads (never changes)
// their own clients' training, food and check-ins through the APEX connector (the `mcp` edge function).

export const AI_KEY_PREFIX = "apex_";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** A new secret key, e.g. apex_3fK9…: 40 random letters and digits (about 238 bits). */
export function makeAiKey(random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))): string {
  let out = "";
  while (out.length < 40) {
    for (const b of random(48)) {
      // 248 = 4 × 62: drop the top values so every character is equally likely.
      if (b < 248 && out.length < 40) out += ALPHABET[b % 62];
    }
  }
  return AI_KEY_PREFIX + out;
}

export const isAiKey = (s: string): boolean => /^apex_[A-Za-z0-9]{40}$/.test(s);

/** Lower-case hex SHA-256: what the database keeps instead of the key. */
export async function hashAiKey(key: string): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The last four characters, so the coach can tell keys apart later. */
export const aiKeyHint = (key: string): string => key.slice(-4);

/** The connector address the coach pastes into ChatGPT or Claude. */
export function connectorUrl(supabaseUrl: string, key: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/mcp/${key}`;
}

/** Hides most of a connector address for display: …/mcp/apex_ab…wxyz */
export function maskConnectorUrl(url: string): string {
  return url.replace(/(apex_[A-Za-z0-9]{2})[A-Za-z0-9]+([A-Za-z0-9]{4})$/, "$1…$2");
}

export interface AiKey {
  id: string;
  label: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export function aiKeyLabelProblem(label: string): string | null {
  const l = label.trim();
  if (!l) return "Give the key a name, like ChatGPT or Claude.";
  if (l.length > 60) return "Keep the name under 60 characters.";
  return null;
}

/** "Used 3 hours ago", "Never used", "Switched off 12 Dec". */
export function aiKeyStatus(k: AiKey, now = new Date()): string {
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (k.revokedAt) return `Switched off ${day(k.revokedAt)}`;
  if (!k.lastUsedAt) return "Never used yet";
  const mins = Math.max(0, Math.round((now.getTime() - new Date(k.lastUsedAt).getTime()) / 60000));
  if (mins < 2) return "Used just now";
  if (mins < 60) return `Used ${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Used ${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `Used ${day(k.lastUsedAt)}`;
}

/** Which assistant a connection is for, read from its name. Null when the name doesn't say. */
export function aiKeyApp(label: string): "Claude" | "ChatGPT" | null {
  if (/claude|anthropic/i.test(label)) return "Claude";
  if (/chat\s*gpt|openai|\bgpt\b/i.test(label)) return "ChatGPT";
  return null;
}

export interface AiConnection {
  /** connected: an assistant has used an address; ready: an address waits for its first use; none: nothing switched on. */
  state: "connected" | "ready" | "none";
  /** The assistants behind the switched-on addresses, e.g. ["Claude", "ChatGPT"]; "AI assistant" when the name doesn't say. */
  apps: string[];
  /** Short words for a badge: "Claude", "Claude and ChatGPT". */
  title: string;
  /** One line for the coach: "Connected to Claude · used 5 minutes ago". */
  line: string;
}

/** The coach's connection at a glance, for the badge on Business and the status card. */
export function aiConnection(keys: AiKey[], now = new Date()): AiConnection {
  const on = keys.filter((k) => !k.revokedAt);
  const apps = [...new Set(on.map((k) => aiKeyApp(k.label) ?? "AI assistant"))];
  const title = apps.length > 1 ? `${apps.slice(0, -1).join(", ")} and ${apps[apps.length - 1]}` : apps[0] ?? "";
  const used = on.filter((k) => k.lastUsedAt).sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""));
  if (used.length) {
    const last = used[0]!;
    return { state: "connected", apps, title, line: `Connected to ${title} · ${aiKeyStatus(last, now).replace(/^Used/, "used")}` };
  }
  if (on.length) return { state: "ready", apps, title, line: `Address made for ${title}. Waiting for its first question.` };
  return { state: "none", apps: [], title: "", line: "Not connected yet" };
}

/** What the assistant can read. Shown to the coach so they know exactly what they're sharing. */
export const AI_TOOLS: { name: string; title: string; note: string }[] = [
  { name: "list_clients", title: "Your clients", note: "Names, goals, last workout, workouts this week and this month, last check-in" },
  { name: "clients_not_trained", title: "Who hasn't trained", note: "Clients with no finished workout in a number of days" },
  { name: "client_workouts", title: "Workouts done", note: "Finished sessions with every exercise, set, weight, reps and RPE" },
  { name: "client_nutrition", title: "Food logs", note: "Calories and macros each day against their targets" },
  { name: "client_check_ins", title: "Check-ins", note: "Weight, energy, mood, sleep and their notes" },
  { name: "client_programme", title: "Current programmes", note: "Every day and exercise of a client's programme" },
  { name: "coach_today", title: "Your day", note: "Who hasn't trained, new check-ins, programmes ending soon, clients with no programme" },
  { name: "client_overview", title: "Client overview", note: "One page per client: weekly sessions, effort, best lifts, weight trend, food" },
];

/** The one thing the assistant can write: a programme draft that waits in Builder for the coach. */
export const AI_WRITE_TOOLS: { name: string; title: string; note: string }[] = [
  { name: "create_programme_draft", title: "Programme drafts", note: "Strength, cardio, mobility or mixed. They wait in Builder until you check and accept them" },
  { name: "propose_programme_change", title: "Changes to a programme", note: "Swap a move, change sets or loads. You see every change side by side and accept it" },
];

/** A programme ChatGPT or Claude wrote, waiting for the coach. `body` is in the APEX programme text format. */
export interface AiDraft {
  id: string;
  name: string;
  body: string;
  note: string | null;
  source: string;
  clientId: string | null;
  createdAt: string;
  usedAt: string | null;
}

/** "3 days a week · 12 exercises" from a draft's text, without the full parser. */
export function aiDraftSummary(body: string): string {
  const lines = body.split("\n");
  const exercises = lines.filter((l) => /\d\s*(?:x|×|sets?)\s*\d/i.test(l)).length;
  const weeks = Math.max(1, lines.filter((l) => /^\s*week\s*\d+/i.test(l)).length);
  const days = lines.filter((l) => /^\s*(day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(l)).length;
  const perWeek = days ? Math.round(days / weeks) : 0;
  return [perWeek ? `${perWeek} day${perWeek === 1 ? "" : "s"} a week` : null, weeks > 1 ? `${weeks} weeks` : null, `${exercises} exercise${exercises === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
}

/** A sample mixed programme for the demo, in the same text format the assistant writes. */
export const SAMPLE_AI_DRAFT_BODY = [
  "Hybrid block 1",
  "Week 1",
  "Monday – Lower strength",
  "A) Back squat 4 x 6 @ 70kg RPE 7, rest 2 min",
  "B1) Romanian deadlift 3 x 10 @ 50kg, rest 90s",
  "B2) Plank 3 x 40s",
  "Wednesday – Engine",
  "A) Rowing 5 x 500m, rest 90s",
  "B) Kettlebell swing 4 x 15 @ 16kg, rest 60s",
  "C) Assault bike 1 x 10 min",
  "Friday – Upper strength",
  "A) Dumbbell bench press 4 x 8 @ 22kg RPE 8, rest 2 min",
  "B) Seated cable row 3 x 12, rest 90s",
  "Saturday – Run and mobility",
  "A) Treadmill run 1 x 5km",
  "B) World's greatest stretch 2 x 5 each side",
  "C) Pigeon stretch 2 x 60s",
].join("\n");

export const AI_EXAMPLE_QUESTIONS = [
  "Who needs me today?",
  "Which clients haven't trained in 7 days?",
  "How did Priya do this week?",
  "Who is under their protein target most days?",
  "Summarise everyone's check-ins from the last fortnight.",
  "Write Priya a 4-week hybrid block: 2 strength days, 1 engine day, 1 run with mobility.",
  "Look at Marcus's programme and draft his next block.",
  "Priya hurt her knee. Swap her squats this week and keep the rest.",
];

export interface AiSetupStep { app: "Claude" | "ChatGPT"; steps: string[] }

export const AI_SETUP: AiSetupStep[] = [
  {
    app: "Claude",
    steps: [
      "Tap Open Claude settings above (claude.ai › Settings › Connectors).",
      "Choose Add, then Add custom connector.",
      "Name it APEX and paste your connector address. Leave the advanced settings empty.",
      "In a chat, switch APEX on from the tools menu and ask a question.",
    ],
  },
  {
    app: "ChatGPT",
    steps: [
      "Tap Open ChatGPT settings above, then Apps (or Connectors) › Advanced settings, and turn on Developer mode.",
      "Back in Apps, choose Create app.",
      "Name it APEX, paste your connector address and pick No authentication.",
      "In a chat, choose Developer mode from the + menu, tick APEX and ask a question.",
    ],
  },
];

/* ---------- Ready-made commands ---------- */

export interface AiCommandArg { name: string; title: string; required: boolean; example: string }

/**
 * Ready-made asks for the coach's assistant. The connector offers the same list as MCP prompts
 * (Claude shows them in its + menu); the coach can also copy them into any chat.
 * `template` uses {name} for each argument; text in [ ] is dropped when that argument is empty.
 * The `mcp` edge function keeps an identical copy (it can't import packages); a test checks they match.
 */
export interface AiCommand { id: string; title: string; when: string; args: AiCommandArg[]; template: string }

const CLIENT_ARG = (required: boolean): AiCommandArg => ({ name: "client", title: "Client", required, example: "Priya" });

export const AI_COMMANDS: AiCommand[] = [
  {
    id: "morning_check", title: "Who needs me today", when: "Every morning, 1 minute", args: [],
    template: "Use APEX coach_today. Give me a short list, most urgent first: who hasn't trained, new check-ins worth a reply (with a one-line reply I could send), programmes ending soon and clients with no programme. Finish with the three things I should do first today.",
  },
  {
    id: "weekly_review", title: "Weekly review", when: "Sunday or Monday", args: [CLIENT_ARG(false)],
    template: "Use APEX to review the last 7 days[ for {client}][ for every active client]: workouts done against the plan, session RPE, weekly load, check-ins, food logs and best lifts (client_overview). For each client give one line on how the week went and one thing I should change or say. Don't change anything in APEX.",
  },
  {
    id: "new_programme", title: "Write a new programme", when: "New client or new block", args: [CLIENT_ARG(true), { name: "brief", title: "What you want", required: true, example: "4 weeks, 3 strength days and 1 run, 45 minutes, home gym with dumbbells" }],
    template: "Read {client}'s overview, recent workouts and current programme in APEX. Then write a new programme: {brief}. Use search_exercises so every name is in the APEX library, set loads from their recent lifts, and save it with create_programme_draft for {client}, with a short note on your thinking. I'll check and accept it in APEX.",
  },
  {
    id: "change_programme", title: "Change a workout", when: "Injury, travel, missed sessions, new kit", args: [CLIENT_ARG(true), { name: "change", title: "What to change", required: true, example: "sore knee this week: swap squats and lunges for knee-friendly moves" }],
    template: "Read {client}'s current programme in APEX (client_programme). Change only this: {change}. Keep everything else exactly as it is. Save it with propose_programme_change, listing each change in a sentence. I'll see the changes side by side in APEX and accept them.",
  },
  {
    id: "next_block", title: "Progress the next block", when: "Programme about to end", args: [CLIENT_ARG(true)],
    template: "Read {client}'s current programme and the last 4 weeks of workouts and check-ins in APEX. Write the next 4-week block that progresses it sensibly (load, reps or volume), keeping the same days and style unless the data says otherwise. Save it with create_programme_draft for {client} and explain the progression in the note.",
  },
  {
    id: "check_in_replies", title: "Reply to check-ins", when: "After check-ins come in", args: [],
    template: "Use APEX coach_today and client_check_ins to find this week's check-ins. For each one, write a short, warm reply in my voice (UK English, 2 to 3 sentences) that mentions something specific from their week. List them by client so I can copy and send them from APEX.",
  },
  {
    id: "nutrition_check", title: "Nutrition check", when: "Weekly", args: [CLIENT_ARG(false)],
    template: "Use APEX client_nutrition for the last 7 days[ for {client}][ for every active client]. Show days logged, average calories and protein against target, and the one food habit to work on next. Keep it short.",
  },
];

/** A command written out, ready to paste: arguments filled in, unused optional parts dropped. */
export function fillAiCommand(c: Pick<AiCommand, "template">, values: Record<string, string | undefined>): string {
  const v = (k: string) => (values[k] ?? "").trim();
  // "[ for {client}][ for every active client]": the first part when client is given, else the second.
  return c.template
    .replace(/\[([^\]]*\{(\w+)\}[^\]]*)\]\[([^\]]*)\]/g, (_m, withArg: string, k: string, without: string) => (v(k) ? withArg : without))
    .replace(/\[([^\]]*\{(\w+)\}[^\]]*)\]/g, (_m, withArg: string, k: string) => (v(k) ? withArg : ""))
    .replace(/\{(\w+)\}/g, (_m, k: string) => v(k) || k)
    .replace(/\s+([.,])/g, "$1");
}

/** Where to open each assistant's connector settings. */
export const AI_SETTINGS_LINKS: Record<"Claude" | "ChatGPT", string> = {
  Claude: "https://claude.ai/settings/connectors",
  ChatGPT: "https://chatgpt.com/#settings/Connectors",
};

/* ---------- Programme as text ---------- */

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * A client's programme in the APEX text format the assistant reads and writes (the same as the connector's
 * client_programme), e.g. to paste into ChatGPT or Claude, or as the base of a change.
 */
export function programToText(p: Program, nameOf: (exerciseId: number) => string): string {
  const lines = [p.name];
  let week = 0;
  for (const d of [...p.days].sort((a, b) => a.week - b.week || a.dayIndex - b.dayIndex)) {
    if (d.week !== week) { week = d.week; lines.push(`Week ${week}`); }
    lines.push(`${WEEKDAYS[d.dayIndex] ?? `Day ${d.dayIndex + 1}`} – ${d.name}`);
    for (const it of d.items) {
      lines.push(`${it.group}) ${nameOf(it.exerciseId)} ${it.sets} x ${it.reps}${it.kg ? ` @ ${it.kg}kg` : ""}${it.rpe ? ` RPE ${it.rpe}` : ""}, rest ${it.restSeconds}s${it.note ? ` (${it.note})` : ""}`);
    }
  }
  return lines.join("\n");
}

/**
 * For the demo: what Claude would send back for "sore knee, swap squats": the same programme with the first
 * squat (or the first lower-body lift) swapped for a goblet squat at a lighter load.
 */
export function sampleAiChange(p: Program, nameOf: (exerciseId: number) => string): { body: string; note: string } | null {
  const text = programToText(p, nameOf);
  const lines = text.split("\n");
  const i = lines.findIndex((l) => /squat|lunge|leg press/i.test(l) && /\d x /.test(l));
  if (i < 0) return null;
  const m = lines[i]!.match(/^(\w+\)) (.+?) (\d+) x (\S+?)(?: @ ([\d.]+)kg)?((?: RPE|,).*)$/);
  if (!m) return null;
  const was = m[2]!;
  const to = /goblet/i.test(was) ? "Box squat" : "Goblet squat";
  const kg = m[5] ? Math.max(8, Math.round((Number(m[5]) * 0.6) / 2) * 2) : 16;
  lines[i] = `${m[1]} ${to} ${m[3]} x 8 @ ${kg}kg${m[6]!.replace(/ RPE [\d.]+/, " RPE 7")}`;
  return { body: lines.join("\n"), note: `Changes: ${was} → ${to.toLowerCase()}, 8 reps at ${kg} kg, while her knee settles. Everything else is the same.` };
}

/* ---------- One tap from APEX into the assistant ---------- */

/** Opens a new chat with the question typed in (ChatGPT and Claude both read ?q=; neither sends it on its own). */
export function askAiUrl(app: "Claude" | "ChatGPT", text: string): string {
  return `${app === "Claude" ? "https://claude.ai/new" : "https://chatgpt.com/"}?q=${encodeURIComponent(text)}`;
}

export interface AiAsk { id: string; title: string; text: string; /** Asks for one more detail first (what to change). */ needs?: { title: string; example: string } }

const cmd = (id: string) => AI_COMMANDS.find((c) => c.id === id)!;

/** What a coach asks most from the Brief. */
export function briefAsks(): AiAsk[] {
  return [
    { id: "morning_check", title: "Who needs me today?", text: fillAiCommand(cmd("morning_check"), {}) },
    { id: "check_in_replies", title: "Draft replies to this week's check-ins", text: fillAiCommand(cmd("check_in_replies"), {}) },
    { id: "weekly_review", title: "Review everyone's week", text: fillAiCommand(cmd("weekly_review"), {}) },
  ];
}

/** Asks about one client, from their profile or from Builder. `change` fills "Change a workout". */
export function clientAsks(name: string, change = ""): AiAsk[] {
  const first = name.split(" ")[0] || name;
  return [
    { id: "overview", title: `How is ${first} doing?`, text: `Use APEX client_overview and client_workouts for ${name}. In five short lines: how the last 4 weeks went, what's improving, anything that worries you, and one thing I should do or say this week. Don't change anything in APEX.` },
    { id: "change_programme", title: `Change ${first}'s workout`, text: fillAiCommand(cmd("change_programme"), { client: name, change }), needs: { title: "What should change?", example: "sore knee this week: swap squats and lunges" } },
    { id: "next_block", title: `Draft ${first}'s next block`, text: fillAiCommand(cmd("next_block"), { client: name }) },
    { id: "check_in_reply", title: `Reply to ${first}'s last check-in`, text: `Read ${name}'s latest check-in in APEX (client_check_ins) and their last week of workouts. Write a short, warm reply in my voice, UK English, 2 to 3 sentences, that mentions something specific. I'll send it from APEX.` },
  ];
}
