import { describe, expect, it } from "vitest";
import { STARTER_TASK_TEMPLATES, cleanTemplates, dueLabel, setTaskDone, sortTasks, taskCounts, taskFromTemplate, taskProblem, taskState, tasksForToday, fromTaskRow, toTaskRow, type ClientTask } from "./tasks";
import { cleanJourney, fillJourneyText, journeyDay, journeyProblem, journeyProgress, journeySummary, nextStep, starterJourney, stepsDue, fromJourneyRow, toJourneyRow } from "./journeys";
import { draftReply, matchSavedReply, replyTopic } from "./replyDraft";
import { cleanMeasures, formatMeasure, measureProblem, measureTrend, putEntry, seriesOf, validMeasureValue, type CustomMeasure } from "./measures";
import { cleanShelf, shelfFromDay, shelfMeta, shelfProblem } from "./shelf";
import { CALM_KEYS, calmOn, cleanHidden, setCalm } from "./clientFeatures";
import { draftProblem, fromTeamFeedRow, scheduleProblem } from "./team";
import type { Workout } from "./types";

const today = "2026-12-14"; // a Monday

const task = (p: Partial<ClientTask>): ClientTask => ({ id: "t", title: "Task", note: "", dueOn: null, doneAt: null, createdAt: "2026-12-10T09:00:00.000Z", source: "coach", ...p });

describe("client tasks", () => {
  it("validates titles, notes and due days", () => {
    expect(taskProblem({ title: " ", note: "" })).toMatch(/title/);
    expect(taskProblem({ title: "x".repeat(81), note: "" })).toMatch(/80/);
    expect(taskProblem({ title: "Ok", note: "", dueInDays: 91 })).toMatch(/90/);
    expect(taskProblem({ title: "Ok", note: "", dueInDays: 3 })).toBeNull();
    for (const t of STARTER_TASK_TEMPLATES) expect(taskProblem(t)).toBeNull();
  });

  it("makes a task from a template with a due date", () => {
    const t = taskFromTemplate({ title: " Photos ", note: "", dueInDays: 2 }, today, "id1", "2026-12-14T08:00:00.000Z");
    expect(t).toMatchObject({ id: "id1", title: "Photos", dueOn: "2026-12-16", doneAt: null, source: "coach" });
    expect(taskFromTemplate({ title: "No date", note: "", dueInDays: null }, today, "id2").dueOn).toBeNull();
  });

  it("labels due dates in plain words", () => {
    expect(dueLabel(task({ dueOn: today }), today)).toBe("Due today");
    expect(dueLabel(task({ dueOn: "2026-12-15" }), today)).toBe("Due tomorrow");
    expect(dueLabel(task({ dueOn: "2026-12-18" }), today)).toBe("Due Fri");
    expect(dueLabel(task({ dueOn: "2027-01-03" }), today)).toBe("Due 3 Jan");
    expect(dueLabel(task({ dueOn: "2026-12-13" }), today)).toBe("1 day late");
    expect(dueLabel(task({ dueOn: "2026-12-11" }), today)).toBe("3 days late");
    expect(dueLabel(task({ doneAt: "2026-12-14T10:00:00Z" }), today)).toBe("Done");
    expect(dueLabel(task({}), today)).toBe("No date");
  });

  it("sorts late first, then by date, done last; counts open and late", () => {
    const list = [
      task({ id: "done", dueOn: "2026-12-10", doneAt: "2026-12-12T10:00:00Z" }),
      task({ id: "nodate" }),
      task({ id: "later", dueOn: "2026-12-20" }),
      task({ id: "late", dueOn: "2026-12-12" }),
      task({ id: "today", dueOn: today }),
    ];
    expect(sortTasks(list, today).map((t) => t.id)).toEqual(["late", "today", "later", "nodate", "done"]);
    expect(taskCounts(list, today)).toEqual({ open: 4, late: 1, done: 1 });
    expect(taskState(list[3]!, today)).toBe("late");
  });

  it("keeps a task ticked today on Today, drops older done ones", () => {
    const list = [task({ id: "a", doneAt: "2026-12-14T09:00:00Z" }), task({ id: "b", doneAt: "2026-12-12T09:00:00Z" }), task({ id: "c" })];
    expect(tasksForToday(list, today, "2026-12-14T00:00:00Z").map((t) => t.id)).toEqual(["c", "a"]);
    expect(setTaskDone(list, "c", true, "now")[2]!.doneAt).toBe("now");
    expect(setTaskDone(list, "a", false)[0]!.doneAt).toBeNull();
  });

  it("cleans templates and maps rows both ways", () => {
    expect(cleanTemplates([{ title: "A", note: "n", dueInDays: 2 }, { title: "" }, null, { title: "B", dueInDays: -1 }])).toEqual([
      { id: "tt-0", title: "A", note: "n", dueInDays: 2 },
      { id: "tt-1", title: "B", note: "", dueInDays: null },
    ]);
    const t = task({ id: "x", dueOn: today, source: "journey" });
    expect(fromTaskRow(toTaskRow(t, "coach", "client"))).toEqual(t);
  });
});

describe("client journeys", () => {
  const j = { ...starterJourney(), on: true };

  it("the starter journey is valid and reads well", () => {
    expect(journeyProblem(j)).toBeNull();
    expect(journeySummary(j)).toBe("3 messages · 3 tasks over 14 days");
  });

  it("counts days from the start and sends each step once", () => {
    expect(journeyDay("2026-12-14", today)).toBe(1);
    expect(stepsDue(j, { startedOn: today, sent: [] }, today).map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(stepsDue(j, { startedOn: "2026-12-11", sent: ["s1", "s2"] }, today).map((s) => s.id)).toEqual(["s3", "s4"]);
    expect(stepsDue({ ...j, on: false }, { startedOn: "2026-12-01", sent: [] }, today)).toEqual([]);
  });

  it("knows the next step and how far along a client is", () => {
    expect(nextStep(j, { startedOn: today, sent: ["s1", "s2"] })).toMatchObject({ step: { id: "s3" }, on: "2026-12-15" });
    expect(journeyProgress(j, { startedOn: "2026-12-11", sent: [] }, today)).toBe("Day 4 of 14");
    expect(journeyProgress(j, { startedOn: "2026-11-01", sent: j.steps.map((s) => s.id) }, today)).toBe("Finished");
    expect(nextStep(j, { startedOn: today, sent: j.steps.map((s) => s.id) })).toBeNull();
  });

  it("fills placeholders", () => {
    expect(fillJourneyText("Hi {first_name}, {coach}", { firstName: "Priya", coach: "Kamal" })).toBe("Hi Priya, Kamal");
  });

  it("rejects bad journeys and cleans stored ones", () => {
    expect(journeyProblem({ ...j, name: "" })).toMatch(/name/);
    expect(journeyProblem({ ...j, steps: [] })).toMatch(/step/);
    expect(journeyProblem({ ...j, steps: [{ ...j.steps[0]!, day: 0 }] })).toMatch(/1 to 120/);
    expect(journeyProblem({ ...j, steps: [{ ...j.steps[0]!, text: " " }] })).toMatch(/message/);
    const clean = cleanJourney({ name: "X", steps: [{ day: 3, kind: "task", text: "T", dueInDays: 2 }, { day: 1, text: "M" }, { day: 500, text: "bad" }] }, "id");
    expect(clean?.steps.map((s) => [s.day, s.kind])).toEqual([[1, "message"], [3, "task"]]);
    expect(fromJourneyRow(toJourneyRow(j, "coach"))).toEqual(j);
  });
});

describe("reply drafts", () => {
  it("reads what the message is about", () => {
    expect(replyTopic("My knee hurts when I squat")).toBe("pain");
    expect(replyTopic("Sorry, missed two sessions, work was crazy")).toBe("missed");
    expect(replyTopic("New PB on deadlift today!")).toBe("win");
    expect(replyTopic("How much protein should I eat?")).toBe("food");
    expect(replyTopic("Can I swap Friday for Saturday?")).toBe("question");
    expect(replyTopic("Thanks for the plan")).toBe("thanks");
    expect(replyTopic("Done")).toBe("general");
  });

  it("writes a draft with the client's name and real week", () => {
    const d = draftReply({ message: "Smashed a new PB!", firstName: "Priya Sharma", week: { done: 3, planned: 4 } });
    expect(d.topic).toBe("win");
    expect(d.text).toContain("Priya");
    expect(d.text).toContain("3 of 4 sessions");
    expect(draftReply({ message: "my back is sore", firstName: "Sam" }).text).toMatch(/Don't train through it/);
  });

  it("prefers the coach's own saved reply when it fits", () => {
    const saved = [{ id: "1", title: "Swap a session", body: "Hi {name}, swap the session to Saturday, that's fine." }, { id: "2", title: "Food", body: "Log your food" }];
    expect(matchSavedReply("Can I swap the Friday session to Saturday?", saved)?.id).toBe("1");
    const d = draftReply({ message: "Can I swap the Friday session to Saturday?", firstName: "Sam", saved });
    expect(d.savedTitle).toBe("Swap a session");
    expect(d.text).toContain("Sam");
  });
});

describe("custom measures", () => {
  const rhr: CustomMeasure = { id: "rhr", name: "Resting heart rate", unit: "bpm", better: "down" };

  it("validates and cleans", () => {
    expect(measureProblem({ name: "", unit: "", better: "up" })).toMatch(/name/);
    expect(measureProblem({ name: "Neck", unit: "centimetres!!", better: "up" })).toMatch(/unit/);
    expect(cleanMeasures([{ name: "A", unit: "cm", better: "down" }, { name: "" }, { id: "x", name: "B" }])).toEqual([
      { id: "m-1", name: "A", unit: "cm", better: "down" },
      { id: "x", name: "B", unit: "", better: "up" },
    ]);
    expect(validMeasureValue(-1)).toBe(false);
    expect(validMeasureValue(NaN)).toBe(false);
    expect(validMeasureValue(62)).toBe(true);
  });

  it("keeps one value a day and knows which way is progress", () => {
    let e = putEntry([], { measureId: "rhr", day: "2026-12-01", value: 64 });
    e = putEntry(e, { measureId: "rhr", day: "2026-12-08", value: 61 });
    e = putEntry(e, { measureId: "rhr", day: "2026-12-08", value: 60 });
    expect(seriesOf(e, "rhr").map((x) => x.value)).toEqual([64, 60]);
    expect(measureTrend(rhr, e)).toMatchObject({ change: -4, good: true });
    expect(measureTrend({ ...rhr, better: "up" }, e)?.good).toBe(false);
    expect(measureTrend(rhr, [])).toBeNull();
    expect(formatMeasure(24.55, "min")).toBe("24.6 min");
  });
});

describe("session shelf", () => {
  const day: Workout = { name: "Lower A", week: 4, ofWeeks: 8, minutes: 45, items: [{ key: "k1", group: "A", exerciseId: 1, sets: 3, reps: "8", kg: 60, rpe: 7, restSeconds: 90, lastTime: "60 kg × 8" }] };

  it("copies a day with its own keys and no client history", () => {
    const s = shelfFromDay(day, "shelf1", "Hotel gym", " No kit ", "2026-12-14T09:00:00Z");
    expect(s.title).toBe("Hotel gym");
    expect(s.note).toBe("No kit");
    expect(s.workout.items[0]).toMatchObject({ key: "shelf1-0", lastTime: "", kg: 60 });
    expect(s.workout).toMatchObject({ week: 1, ofWeeks: 1, name: "Hotel gym" });
    expect(shelfMeta(s)).toBe("45 min · 1 exercise");
  });

  it("checks and cleans shelf sessions", () => {
    expect(shelfProblem({ title: "", note: "", workout: day })).toMatch(/name/);
    expect(shelfProblem({ title: "Empty", note: "", workout: { ...day, items: [] } })).toMatch(/no exercises/);
    expect(cleanShelf([{ id: "a", title: "A", workout: day }, { title: "no workout" }, { title: "", workout: day }])).toHaveLength(1);
  });
});

describe("calm mode", () => {
  it("hides and shows the calm set together, leaving other switches alone", () => {
    const on = setCalm(["nutrition"], true);
    expect(calmOn(on)).toBe(true);
    expect(on).toEqual(cleanHidden(["nutrition", ...CALM_KEYS]));
    const off = setCalm(on, false);
    expect(off).toEqual(["nutrition"]);
    expect(calmOn(["dash"])).toBe(false);
  });
});

describe("scheduled team posts", () => {
  const now = new Date("2026-12-14T19:00:00Z");
  it("allows 5 minutes to 60 days ahead", () => {
    expect(scheduleProblem("2026-12-14T19:02:00Z", now)).toMatch(/five minutes/);
    expect(scheduleProblem("2027-03-01T09:00:00Z", now)).toMatch(/60 days/);
    expect(scheduleProblem("nonsense", now)).toMatch(/Pick/);
    expect(scheduleProblem("2026-12-16T07:00:00Z", now)).toBeNull();
    expect(draftProblem({ kind: "note", title: "Hi", detail: null, postAt: "2026-12-16T07:00:00Z" })).toBeNull();
  });
  it("marks a future post as scheduled", () => {
    const row = { id: "1", kind: "note" as const, title: "T", detail: null, author: "Kamal A.", is_coach: true, is_me: true, fives: 0, i_fived: false };
    expect(fromTeamFeedRow({ ...row, created_at: "2999-01-01T00:00:00Z" }).scheduled).toBe(true);
    expect(fromTeamFeedRow({ ...row, created_at: "2020-01-01T00:00:00Z" }).scheduled).toBeUndefined();
  });
});
