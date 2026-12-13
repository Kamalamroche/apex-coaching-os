/* Trainer-app banners (13 Dec 2026): one set made with Higgsfield in Kamal's Pinterest board look, the same as the client
   app pictures: cool slate studios, light-grid ceilings, lockers, dusk silhouettes, black and white kit with small volt
   accents. Every picture is 21:9 with the people right of centre and calm space round them, so the wide desktop banners
   show them whole and the near-square phone banners keep them in frame: the x focus picks the people, the y focus the
   head height. */

type Art = { src: string; focus: string; word: string; ink: "light"; narrow?: { src: string; focus: string } };
const art = (file: string, focus: string, word: string, narrowFocus?: string): Art => ({
  src: `/hero/coach/${file}.webp`, focus, word, ink: "light",
  // Groups are too wide for a phone crop of the 21:9 picture: they get a taller 4:5 framing of their own.
  ...(narrowFocus ? { narrow: { src: `/hero/coach/${file}-tall.webp`, focus: narrowFocus } } : {}),
});

export const COACH_BANNERS = {
  /** Morning brief: no person, so it suits every trainer (Kamal): a laptop and a coffee on a window ledge, morning daylight. */
  brief: art("brief", "88% 50%", "Brief"),
  /** Business: a trainer and owner by the perforated lockers, notebook in hand. */
  business: art("business", "75% 20%", "Business"),
  /** 1:1 sessions: a trainer lacing up in the locker room before the day's sessions. */
  sessions: art("sessions", "72% 40%", "Sessions"),
  /** Train with me page: a coached goblet squat by the rack. */
  page: art("page", "74% 45%", "Coach", "center 60%"),
  /** Gym: five trainers under the light grid. */
  gym: art("gym", "50% 45%", "Gym", "center 20%"),
  /** Month in review: three silhouettes at dusk on a glossy floor. */
  month: art("month", "72% 50%", "Month"),
} as const;
