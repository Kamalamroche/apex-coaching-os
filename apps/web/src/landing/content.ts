import type { IconName } from "@apex/ui";

/* All words and pictures for the public website at /. Original APEX copy, UK English.
   Rules: only sell what exists today, no invented customer numbers or reviews (UK advertising rules),
   feature cards and the client app phones show real screens from the demo app (apps/web/public/site, re-shoot when the app UI changes). */

/* Banner video: the APEX light pyramid in red particles (original Higgsfield render, 26 Nov 2026).
   16 s loop: flames move inside the pyramid, light surges up the beams and the peak flares, then the
   two peaks from the logo slowly draw themselves as fine lines of light at the big pyramid's own angle,
   nested under its tip, with dots streaming up them like the beams; they breathe with the light and burn
   away upwards in sparks.
   Hosted on the same Higgsfield CDN as the exercise demo clips; the poster frames ship with the site. */
/* Banner v11 (30 Nov 2026, Kamal's pick): a point-of-view opener, a blonde boxer in white gloves and colour-shift
   runner sunglasses throws a fast jab-cross: the jab stops short with her face still in view, then the right cross
   drives into the lens and a quick white flash cuts to the sled push, London run and desert run. A whip pan lands in
   a closed gym under a ceiling of big square light boxes, black rubber tile floor, one orange wall timer: shot from
   low, an athlete in a black cap stands still, hands on hips, chin down, lifts her head to the camera as it glides in
   through a soft haze; quick flash cuts carry her to a real-time tuck jump against a softly blurred hall and to her
   hang clean stepping onto a worn wooden plyo box, then a straight cut (as her foot lands) shows the swimmer's racing
   dive in a tight streamline, arms locked forward and legs together; his entry splash rises in slow motion and the white water carries
   the cut back to the boxer. Original Higgsfield footage (Kling 4.0 and
   Cinema Studio 3.0, 1080p), 15 s seamless loop, shipped
   with the site. */
/* Banner v3 (3 Dec 2026): Kamal's grey 3D studio from his reference (IMG_7834, a ball rolling down through
   sculptures while the camera scrolls DOWN from one scene to the next). Four scenes, each one reason to pick APEX.
   One clear glass tube carries the ball all the way down: a PDF plan curling into the tube (Import), a round glass
   helix onto an electronic clock whose red digits tick past 07:30 (Save time), gated glass paths where only the
   coach's gate opens (You decide), four tidy tubes meeting on the APEX pyramid (All in one). Original Higgsfield
   pictures (gpt_image_2_6) and moves (Kling 4.0, 1080p), 30 s loop; the clock digits are drawn on in post, tracked
   to the display. The words are live text that change with the film (`at` = second in the loop when the scene settles). */
export type BannerScene = { n: string; title: string; body: string; points: string[]; side: "l" | "r"; at: number };
export const BANNER = {
  video: "/site/banner-v3.mp4",
  small: "/site/banner-v3-phone.mp4",
  poster: "/site/banner-v3-poster.webp",
  scenes: [
    { n: "01", title: "Import", body: "Drop in your PDF or spreadsheet programmes. APEX reads them, and your clients move across in minutes.", points: ["PDF", "Spreadsheets", "Other apps"], side: "l", at: 0 },
    { n: "02", title: "Save time", body: "Templates, a drag-and-drop builder and a 07:30 Morning Brief that shows who needs you today.", points: ["Templates", "Builder", "Morning Brief"], side: "r", at: 7.58 },
    { n: "03", title: "You decide", body: "Smart suggestions, never surprises. Nothing reaches a client until you approve it.", points: ["Your plans", "Your rules", "Your clients"], side: "l", at: 15.17 },
    { n: "04", title: "All in one", body: "Programmes, food, check-ins, messages and payments in one app. Free for your first 3 clients.", points: ["Train", "Eat", "Get paid"], side: "r", at: 22.75 },
  ] as BannerScene[],
  /* loop length in seconds */
  length: 30.33,
};
export const HERO_VIDEO = "/site/banner-v11.mp4";
/* 720p cut for phones. */
export const HERO_VIDEO_SMALL = "/site/banner-v11-phone.mp4";
/* Poster = the first frame (the boxer in her guard); reduced motion shows the same frame. */
export const HERO_POSTER = "/site/banner-v11-poster.webp";
export const HERO_STILL = "/site/banner-v11-poster.webp";
export const HERO_STILL_SMALL = "/site/banner-v11-poster-phone.webp";
export const END_POSTER = "/site/pyramid-poster.webp";
/* Closing section: the same pyramid and dots without the logo (8 s loop). */
export const END_VIDEO = "https://d2ol7oe51mr4n9.cloudfront.net/user_3DPpfwYNBnG9nrFE2TptrXXNck3/62b77a74-3752-4765-9efc-d62c9a03aac9.mp4";

/* Reel banner slides (27 Nov 2026): bright athlete pictures on solid colours, made with Higgsfield (gpt_image_2_6), in
   the token colours (accent and chart colours). Each slide changes the big word (COACH( )ING, LIFT( )ING ...) and the
   card colour. Athletes vary in ethnicity; plain clothing, no logos. */
export type ReelSlide = { id: string; word: string; label: string; photo: string; tone: string; alt: string };
export const REEL: ReelSlide[] = [
  { id: "coach", word: "COACH", label: "Coaching", photo: "/site/reel-coach.webp", tone: "var(--site-accent)", alt: "A trainer with a tablet cueing a client, on red" },
  { id: "lift", word: "LIFT", label: "Strength", photo: "/site/reel-lift.webp", tone: "var(--viz-1)", alt: "A woman pressing a barbell overhead, on blue" },
  { id: "stretch", word: "STRETCH", label: "Mobility", photo: "/site/reel-stretch.webp", tone: "var(--viz-3)", alt: "A woman in a deep side stretch, on teal" },
  { id: "box", word: "BOX", label: "Conditioning", photo: "/site/reel-box.webp", tone: "var(--viz-4)", alt: "A man throwing a straight punch in boxing gloves, on violet" },
  { id: "sprint", word: "SPRINT", label: "Speed", photo: "/site/reel-sprint.webp", tone: "var(--viz-2)", alt: "A man sprinting with a high knee drive, on orange" },
];

export type Tour = {
  id: string;
  tab: string;
  icon: IconName;
  title: string;
  body: string;
  points: string[];
  shot: string;
  alt: string;
  /* Which part of the screenshot stays in view when the card crops it. */
  pos?: string;
};

/* The poster chapters under "One place for the whole job": one row, pictures turning on the left (PosterDeck in
   Posters.tsx), the matching words on the right. Kamal, 29 Nov: the progress picture is out, form check and plan in. */
export const CHAPTERS: { id: "brief" | "train" | "form" | "plan"; kicker: string; title: string; body: string; points: string[] }[] = [
  {
    id: "brief", kicker: "Every morning", title: "Know who needs you.",
    body: "Missed sessions, stalled lifts, unread messages and check-ins waiting for a reply, ranked by what matters. Suggestions wait for your OK, and clients only see your decisions.",
    points: ["Sessions done this week at a glance", "Who needs you today, in order", "A short setup list for new coaches"],
  },
  {
    id: "train", kicker: "In their pocket", title: "Today's session, one tap away.",
    body: "Clients open straight onto the workout you wrote, with cues, a rest timer, a plate calculator and last time's numbers on every set. No download needed.",
    points: ["Guided sets with timers and cues", "Habits, check-ins and messages to you", "Adds to the home screen like an app"],
  },
  {
    id: "form", kicker: "From anywhere", title: "Fix their form between sessions.",
    body: "Clients film a set and send it to you. You watch it, reply with a cue, and they try again on the next set.",
    points: ["Form videos waiting in one list", "Your reply sits on their exercise", "Personal bests, measurements and photos alongside"],
  },
  {
    id: "plan", kicker: "Your programme", title: "You plan the week. They show up today.",
    body: "Write the programme once and each client opens on the right session for the day. You stay in charge of every change.",
    points: ["Weekly plans you write and own", "Today's session ready when they open the app", "Missed days flagged in your morning brief"],
  },
];

/* Feature index under the posters: words only, one line each. */
export const TOUR: Tour[] = [
  {
    id: "brief", tab: "Morning brief", icon: "brief",
    title: "Start every day knowing who needs you.",
    body: "One calm screen ranks your clients by what matters: missed sessions, stalled lifts, unread messages and check-ins waiting for a reply.",
    points: ["Sessions done this week at a glance", "Who needs you today, in order", "A short setup list for new coaches"],
    shot: "/site/coach-brief-dark.webp", alt: "The APEX coach morning brief with active clients, sessions done and who needs attention today",
  },
  {
    id: "build", tab: "Programme builder", icon: "build",
    title: "Write programmes the way you think.",
    body: "Drag from a library of 654 exercises, build supersets and circuits, then reuse your best weeks as templates. Import a PDF or paste your notes to start faster.",
    points: ["Sets, reps, load, RPE and rest per set", "Last session's numbers beside every exercise", "Templates, week tools and PDF import"],
    shot: "/site/coach-builder-dark.webp", alt: "The APEX programme builder with a lower body strength session and the exercise library",
  },
  {
    id: "clients", tab: "Clients", icon: "clients",
    title: "Your whole roster on one table.",
    body: "Training, check-ins, habits, food and how recently you spoke, side by side for every client. Sort by who is slipping and act in a tap.",
    points: ["Health score for every client", "Tags for online, hybrid and in person", "Message or programme several at once"],
    shot: "/site/coach-clients-dark.webp", alt: "The APEX client table with training, check-ins, habits and food for six sample clients",
  },
  {
    id: "food", tab: "Nutrition", icon: "food",
    title: "Nutrition coaching without the spreadsheets.",
    body: "Set targets, write meal plans and see what clients actually eat. Insights point out patterns, and you decide what to change.",
    points: ["Calorie and macro targets", "Meal plans and food logs", "Protein through the day"],
    pos: "50% 0", shot: "/site/coach-nutrition-dark.webp", alt: "The APEX nutrition screen with a client's targets and food logged today",
  },
  {
    id: "money", tab: "Business", icon: "money",
    title: "Run the business side in the same place.",
    body: "Services, session packs, memberships, group classes, contracts and your own public page with enquiries. See money owed before it becomes awkward.",
    points: ["Bookings, packs and memberships", "Contracts and waivers signed in the app", "Your own page for new leads"],
    shot: "/site/coach-business-dark.webp", alt: "The APEX business screen with a monthly income goal and coaching tools",
  },
  {
    id: "client", tab: "Client app", icon: "today",
    title: "An app your clients actually open.",
    body: "It opens on today's session, with cues, timers, habits, check-ins and messages to you. No download needed.",
    points: [],
    shot: "/site/client-today-dark.webp", alt: "The APEX client app opening on today's session",
  },
];

export const CLIENT_SCREENS = [
  { src: "/site/client-today-dark.webp", label: "Today", alt: "Client app opening on today's session, Lower A, with the week above it" },
  { src: "/site/client-train-dark.webp", label: "Training", alt: "Client app showing the current strength block and exercise library" },
  { src: "/site/client-progress-dark.webp", label: "Progress", alt: "Client app showing 13 weeks of progress with weight and waist changes" },
  { src: "/site/client-messages-dark.webp", label: "Messages", alt: "Client app messages with the coach, including a voice note button" },
];

/* Editorial colour photos for the screen wall (8 Dec 2026, Higgsfield gpt_image_2_6 plus Kamal's orange profile picture, after his reference video):
   bold colour backdrops, varied athletes, food and still life. Mixed in between the real app screens. */
export const WALL_PHOTOS: { src: string; k: string; v: string }[] = [
  ["jump", "New PB", "Box jump 72 cm"], ["profile", "Streak", "Day 42"], ["sunset", "Run", "5 km · 24:10"],
  ["portrait", "Check-in", "Sent to coach"], ["pavilion", "Studio 2", "Today 09:00"], ["pink", "Habits", "3 of 3 done"],
  ["runner", "Rest", "1:30"], ["acid", "New PB", "Deadlift 100 kg"], ["water", "Water", "2.5 of 2.5 L"],
  ["bowl", "Protein", "42 g · lunch"], ["dune", "Mobility", "12 min"], ["chair", "Rest day", "Recovery 86"],
  ["emerald", "Coach", "Great week, Ana"],
].map(([n, k, v]) => ({ src: `/site/wall/${n}.webp`, k: k!, v: v! }));

/* "Simple for your clients" stage under the wall (8 Dec 2026), after Kamal's reference video IMG_8009: one scene per
   client point. Background = Higgsfield colour photo; real app screens and cards cut from the demo app build on top. */
export const STAGE_SCENES: { bg: string; at: number; phones: string[]; cards: { src: string; x: number; y: number; w: number }[]; chip: [string, string] }[] = [
  { bg: "/site/stage/bg-blue.webp", at: 62, phones: ["/site/app/today.webp"],
    cards: [{ src: "/site/stage/card-week.webp", x: -78, y: 16, w: 46 }, { src: "/site/stage/card-day.webp", x: 76, y: 40, w: 34 }], chip: ["Today", "Lower A · 48 min"] },
  { bg: "/site/stage/bg-desert.webp", at: 40, phones: ["/site/app/workout.webp"],
    cards: [{ src: "/site/stage/card-rest.webp", x: -80, y: 58, w: 46 }, { src: "/site/stage/card-last.webp", x: 78, y: 14, w: 44 }], chip: ["Set 1 done", "Trap bar 70 kg × 5"] },
  { bg: "/site/stage/bg-mustard.webp", at: 36, phones: ["/site/app/formfilm.webp"],
    cards: [{ src: "/site/stage/card-score.webp", x: 78, y: 20, w: 40 }], chip: ["Form check", "Every rep measured"] },
  { bg: "/site/stage/bg-orange.webp", at: 34, phones: ["/site/app/measures.webp", "/site/app/progress.webp", "/site/app/calendar.webp"],
    cards: [{ src: "/site/stage/card-weight.webp", x: 84, y: 10, w: 34 }], chip: ["15 weeks", "Waist −3.5 cm"] },
  { bg: "/site/stage/bg-lilac.webp", at: 64, phones: ["/site/app/recovery.webp", "/site/app/load.webp"],
    cards: [{ src: "/site/stage/card-load.webp", x: -84, y: 14, w: 40 }, { src: "/site/stage/card-ready.webp", x: 82, y: 54, w: 40 }], chip: ["Weekly load", "Spikes flagged early"] },
  { bg: "/site/stage/bg-emerald.webp", at: 66, phones: ["/site/app/messages.webp"],
    cards: [{ src: "/site/stage/card-habits.webp", x: -86, y: 20, w: 50 }, { src: "/site/stage/card-fuel.webp", x: 76, y: 46, w: 36 }], chip: ["Coach", "Replied in 2 min"] },
];

/* "Simple for your clients" screen wall (8 Dec 2026, retaken 15 Dec in the Light app with the new charts): twenty real screens from the APEX client app (demo data),
   shown on a tilted wall whose columns glide upward at different speeds */
export const FEATURE_SCREENS = [
  { src: "/site/app/today.webp", label: "Today's session" },
  { src: "/site/app/strength.webp", label: "Strength chart with PBs" },
  { src: "/site/app/day.webp", label: "Your day" },
  { src: "/site/app/formcheck.webp", label: "Form checks" },
  { src: "/site/app/train.webp", label: "Training block" },
  { src: "/site/app/measures.webp", label: "Body measurements" },
  { src: "/site/app/library.webp", label: "Exercise library" },
  { src: "/site/app/recovery.webp", label: "Recovery" },
  { src: "/site/app/load.webp", label: "Weekly load" },
  { src: "/site/app/readiness.webp", label: "Readiness check" },
  { src: "/site/app/calendar.webp", label: "Training calendar" },
  { src: "/site/app/food.webp", label: "Food today" },
  { src: "/site/app/night.webp", label: "Sleep" },
  { src: "/site/app/progress.webp", label: "Progress" },
  { src: "/site/app/cardio.webp", label: "Cardio" },
  { src: "/site/app/habits.webp", label: "Habits" },
  { src: "/site/app/messages.webp", label: "Coach messages" },
  { src: "/site/app/goals.webp", label: "Goals" },
  { src: "/site/app/team.webp", label: "Team" },
  { src: "/site/app/challenge.webp", label: "Challenges" },
  { src: "/site/app/classes.webp", label: "Group classes" },
];

export const CLIENT_POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: "today", title: "Opens on today", body: "No menus to dig through. The session you wrote is the first thing they see." },
  { icon: "train", title: "Guided sessions", body: "Cues, rest timer, plate maths and last time's numbers on every set." },
  { icon: "form", title: "Form checks, measured", body: "They film a set on their phone. You see every rep measured: depth, angles, bar speed." },
  { icon: "progress", title: "Progress they can feel", body: "Charts they can read to the day, photos, measurements and new bests flagged." },
  { icon: "sleep", title: "Recovery and load they can see", body: "Sleep, heart-rate variability, readiness and a weekly load against their own range, so you both know when to push and when to back off." },
  { icon: "chat", title: "You, one tap away", body: "Messages, voice notes and form-check videos go straight to you." },
];

/* The four labels every AI output carries in the product. */
export const LABELS = [
  { kind: "Data", body: "What was logged: sets, food, sleep, check-ins." },
  { kind: "Insight", body: "A pattern APEX spots, with the numbers behind it." },
  { kind: "AI suggestion", body: "A proposed change. It waits for you." },
  { kind: "Coach decision", body: "Only what you accept reaches your client." },
];

export const STEPS = [
  { n: "01", title: "Set up your business", body: "Sign in with your email, name your business and add your services and prices." },
  { n: "02", title: "Invite your clients", body: "Send each client a private link. The app runs in their phone's browser and adds to the home screen." },
  { n: "03", title: "Coach from one place", body: "Write programmes, reply to check-ins and see each morning who needs you." },
];

/* Proposed pricing, not live yet: billing arrives with Stripe. */
/* lit = how many of the 50 picture tiles on the dark card light up for the plan; tag = the card's corner label. */
export const PLANS = [
  { name: "Starter", price: "£0", clients: "Up to 3 clients", note: "Try everything with your first clients.", lit: 3, tag: "3 clients" },
  { name: "Coach", price: "£35", clients: "Up to 30 clients", note: "For a full one-to-one diary.", featured: true, lit: 30, tag: "30 clients" },
  { name: "Studio", price: "£69", clients: "Up to 100 clients", note: "For busy coaches and small teams.", lit: 50, tag: "100 clients" },
  { name: "Team", price: "£119", clients: "Unlimited clients", note: "For gyms and coaching teams.", lit: 50, tag: "Unlimited" },
];

/* Pricing "shop" (7 Dec 2026, from Kamal's product-page video IMG_7943): a dark card on the left with a grid of APEX
   pictures (one sprite, /site/price-grid.webp, 5 x 10 tiles: dark, white and colour tiles spread evenly: studio athletes, daylight athletes, food from Higgsfield sheets c09b05f2, 0196512f, 74e4be02) and the plan name, the buying column on the right. */
export const SHOP_INSIDE: { icon: "plan" | "food" | "progress" | "chat" | "pay" | "phone"; title: string; body: string }[] = [
  { icon: "plan", title: "Programmes", body: "Builder, 654 exercises with cues and steps, blocks and progressions." },
  { icon: "food", title: "Nutrition", body: "Targets, meal plans, recipes and food logs." },
  { icon: "progress", title: "Check-ins and progress", body: "Habits, photos, measurements and PBs." },
  { icon: "chat", title: "Messages", body: "Chat and voice notes with every client." },
  { icon: "pay", title: "Payments", body: "Sessions, memberships and money owed." },
  { icon: "phone", title: "Client app", body: "Included. Runs in the browser, no download." },
];
export const SHOP_MEDIA = [
  { src: "/site/shop-stretch.webp", alt: "A woman in a cream long-sleeve top in a deep side lunge stretch against a grey concrete wall" },
  { src: "/site/shop-medball.webp", alt: "A man in a white long-sleeve top rotating with a black medicine ball by a bright gym window" },
  { src: "/site/shop-yoga.webp", alt: "A woman seen from behind meditating on a wooden deck above misty mountains at sunrise" },
];

export const FAQ = [
  { q: "Do my clients need to download an app?", a: "No. The client app runs in the phone's browser and can be added to the home screen like any other app. They tap your invite link and they are in." },
  { q: "Are any features locked behind higher plans?", a: "No. Every plan includes every feature. Plans only differ in how many active clients you coach. Your own branding on the client app is available as an add-on." },
  { q: "Does the AI change my clients' programmes?", a: "Never on its own. AI suggestions are clearly labelled and wait for you. Nothing reaches a client until you accept it." },
  { q: "How do I get started?", a: "Sign in with your email, name your coaching business, then send each client a private invite link. Most coaches run their first session the same afternoon." },
  { q: "Can I try it before I sign up?", a: "Yes. Open the demo to explore the coach and client apps with sample data, no account needed." },
  { q: "Who is behind APEX?", a: "APEX is built by a working personal trainer at HELIX, for coaches who would rather spend their time coaching than on admin." },
];

/* "Why APEX" sliding panels (order since 3 Dec 2026: the phone film first, then the boxer photo, then You decide): three colour panels, one open at a time, each with a Higgsfield art piece that
   moves gently (a short silent loop). Facts are real: 654 exercises, free for 3 clients, coach approves. */
/* "Every feature" panel: bright APEX pictures stack up on a phone one by one, are pulled into the APEX mark, then come
   back out. Each card names one feature that is live in the app today. x, y and w are % of the phone screen. */
export type FeatureCard = { label: string; x: number; y: number; w: number; r: number; src?: string; pos?: string;
  /* a drawn app card instead of a photo: panel tone, icon name and one big line */
  tone?: string; icon?: "build" | "money" | "camera" | "progress" | "chat" | "food"; big?: string };
export const FEATURE_CARDS: FeatureCard[] = [
  { label: "Programmes", tone: "var(--viz-2)", icon: "build", big: "Week 3", x: 28, y: 1, w: 34, r: -3 },
  { label: "Food", src: "/recipes/r-chicken-grain-bowl-480.webp", x: 48, y: 13, w: 34, r: 4 },
  { label: "Payments", tone: "var(--viz-3)", icon: "money", big: "£45 paid", x: 3, y: 25, w: 42, r: -4 },
  { label: "Workouts", src: "/site/reel-lift.webp", pos: "50% 18%", x: 40, y: 27, w: 44, r: 2 },
  { label: "Check-ins", tone: "var(--viz-4)", icon: "camera", big: "Week 6", x: 6, y: 44, w: 40, r: 3 },
  { label: "Meal plans", src: "/recipes/r-berry-shake-480.webp", x: 50, y: 45, w: 42, r: -3 },
  { label: "Progress", tone: "var(--viz-1)", icon: "progress", big: "New PB", x: 12, y: 61, w: 44, r: 1 },
  { label: "Messages", tone: "#fff", icon: "chat", big: "Nice work!", x: 54, y: 64, w: 38, r: -2 },
];

export type WhyPanel = { id: string; title: [string, string]; body: string; facts: [string, string][]; side: string; still: string; film: string; alt: string };
export const WHY: WhyPanel[] = [
  { id: "features", title: ["Every", "feature"], body: "From the plan to the payment: programmes, movement analysis from your clients' own videos, progress charts, client journeys, live sessions, your own exercise library and your logo on the client app, all in one app and on every plan. Nothing is locked behind a tier.",
    facts: [["Covers", "Plans to payments"], ["Start", "Free for 3 clients"], ["Clients", "App included"]], side: "Every feature",
    still: "/site/why-features.webp", film: "", alt: "A phone where APEX feature cards stack up one by one" },
  { id: "coach", title: ["Results", "you can prove"], body: "Every session, check-in, photo and measurement lands in one timeline, so you show clients the change you coached and give them a reason to keep training with you.",
    facts: [["Track", "Every session"], ["Prove", "Photos and PBs"], ["Keep", "Clients longer"]], side: "Results you can prove",
    still: "/site/why-pair.webp", film: "", alt: "The same man before and after in side profile: his heavier self faded behind, his lean self standing tall in side light" },
  { id: "decide", title: ["Coach", "more clients"], body: "Run one-to-ones, online plans, group classes and session packs from one app. Reuse your best weeks as templates and take on more clients without more admin, while nothing reaches a client until you approve it.",
    facts: [["Coach", "In person, online"], ["Sell", "Packs, classes"], ["Start", "Free, 3 clients"]], side: "Coach more clients",
    still: "/site/why-duo.webp", film: "", alt: "A man in sky blue in a deep lunge, back knee near the ground, with two white kettlebells by a concrete wall while a woman in coral behind him reaches down to hers, arm stretched back" },
];

/* Coach stage under "One place for the whole job" (8 Dec 2026, from the competitor review): same scene machinery as
   the client stage, but each scene shows a real coach-app window (demo data, captured at 1280 px) on a Higgsfield
   colour photo of a trainer (jobs 84154414 terracotta, 1a4314a7 cobalt, e76a4e30 sage, 2935d397 sand; natural rooms since 8 Dec 18:20: edits 61a648ab, fd29804f, 5a5454b0, 74bc2128; brief = lady on sofa cd1efe9b, clients = headphones man in the setup lounge 05d3f06d). */
export const COACH_POINTS: { icon: IconName; title: string; body: string }[] = [
  { icon: "brief", title: "Morning Brief", body: "Every morning, who needs you today, ranked. Suggestions wait for your OK." },
  { icon: "form", title: "Movement analysis", body: "Every rep from a client's video measured: depth, joint angles, bar speed, best-rep ghost." },
  { icon: "build", title: "Programme builder", body: "Your own exercise library, blocks, supersets, drafts from ChatGPT or Claude to check." },
  { icon: "clients", title: "Clients and food", body: "Training, check-ins, habits and food for every client in one table." },
  { icon: "chat", title: "Messages and journeys", body: "Plan a client's first weeks once. Welcome, tasks and nudges go out on the right day." },
  { icon: "money", title: "Business and payments", body: "Income goal, money owed, packs, classes, contracts and your own brand." },
];
export const COACH_SCENES: { bg: string; win: string; cards: { src: string; x: number; y: number; w: number }[]; chip: [string, string] }[] = [
  { bg: "/site/coach/bg-brief.webp", win: "/site/coach/win-brief.webp",
    cards: [{ src: "/site/coach/card-needs.webp", x: 30, y: 30, w: 62 }, { src: "/site/coach/card-plateau.webp", x: 42, y: 56, w: 42 }], chip: ["07:30", "3 clients need you"] },
  { bg: "/site/coach/bg-analysis.webp", win: "/site/coach/win-analysis.webp",
    cards: [], chip: ["Back squat", "100 / 100"] },
  { bg: "/site/coach/bg-builder.webp", win: "/site/coach/win-builder.webp",
    cards: [{ src: "/site/coach/card-drafts.webp", x: 30, y: 30, w: 58 }, { src: "/site/coach/card-trap.webp", x: 36, y: 60, w: 58 }], chip: ["Published", "Priya · Week 4"] },
  { bg: "/site/coach/bg-clients.webp", win: "/site/coach/win-clients.webp",
    cards: [{ src: "/site/coach/card-kcal.webp", x: 24, y: 14, w: 38 }], chip: ["Insight", "Protein light at breakfast"] },
  { bg: "/site/coach/bg-messages.webp", win: "/site/coach/win-messages.webp",
    cards: [{ src: "/site/coach/card-tools.webp", x: 30, y: 54, w: 44 }], chip: ["Journey on", "First two weeks"] },
  { bg: "/site/coach/bg-business.webp", win: "/site/coach/win-business.webp",
    cards: [{ src: "/site/coach/card-goal.webp", x: 34, y: 22, w: 56 }, { src: "/site/coach/card-money.webp", x: 40, y: 52, w: 54 }], chip: ["December", "£1,220 in fees"] },
];

/* "What 20 clients costs" under the plans. Kamal, 8 Dec 2026: keep rivals unnamed. The range is the Coach-level price
   for 20 clients across five well-known coaching apps (third-party listings, Nov–Dec 2026, converted to £). */
export const COST_ROWS: [string, string, string][] = [
  ["Price for 20 clients", "£35 a month", "About £39 to £54 a month"],
  ["Meal plans and nutrition", "Included", "Often an add-on"],
  ["Payments, packs and classes", "Included", "Often an add-on or a fee"],
  ["Client app", "Included, no download", "Usually an app store download"],
  ["Priced in", "Pounds (£)", "Mostly US dollars"],
];
export const TRUST = ["Made in the UK", "Prices in £", "Data stored in London", "Export everything any time", "Cancel any time"];

/* Founder block in "You stay in charge" (Kamal, 8 Dec 2026: with his name and photo). Photo = his orange profile picture. */
export const FOUNDER = {
  name: "Kamal Amroche",
  role: "Personal trainer, founder of HELIX and APEX",
  photo: "/site/wall/profile.webp",
  body: "APEX started as the app Kamal needed for his own clients: one place to write the plan, see who needs him each morning and get paid, without handing the coaching to an algorithm.",
};
