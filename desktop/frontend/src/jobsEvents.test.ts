import { describe, expect, it } from "vitest";
import {
  buildJobPayload,
  defaultJobDraft,
  describeDraftSchedule,
  formatSchedule,
  payloadToDraft,
  validateJobDraft,
  type JobDraft,
} from "./jobsFormat";
import { describeFirstRun } from "./jobsFirstRun";
import { draftToSchedule } from "./jobsScheduleDraft";
import { eventForge, eventLimitOptions, heardFromAnyProject, splitNames, type JobEventKind } from "./jobsEvents";
import { textToPrompt } from "./composerValue";

function eventDraft(values: Partial<JobDraft>): JobDraft {
  return {
    ...defaultJobDraft(),
    label: "Fix CI",
    prompt: textToPrompt("Make the checks pass."),
    scheduleKind: "event",
    ...values,
  };
}

describe("an event with no project", () => {
  it("is heard from any of them, unless it's no project's to begin with", () => {
    for (const eventOn of ["ciFailed", "serviceCrashed", "agentFinished", "prOpened", "issueAssigned"] as const) {
      expect(heardFromAnyProject(eventDraft({ eventOn }))).toBe(true);
      expect(heardFromAnyProject(eventDraft({ eventOn, targets: ["web"] }))).toBe(false);
      expect(heardFromAnyProject(eventDraft({ eventOn, everyProject: true }))).toBe(false);
    }
    expect(heardFromAnyProject(eventDraft({ eventOn: "mailReceived" }))).toBe(false);
    expect(heardFromAnyProject(eventDraft({ eventOn: "issueAssigned", eventTracker: "linear" }))).toBe(false);
    expect(heardFromAnyProject(eventDraft({ eventOn: "agentFinished", eventFrom: "docs" }))).toBe(false);
  });

  it("asks the site its news comes from", () => {
    expect(eventForge(eventDraft({ eventOn: "ciFailed" }))).toBe("repo");
    expect(eventForge(eventDraft({ eventOn: "issueAssigned", eventTracker: "gitlab" }))).toBe("gitlab");
    expect(eventForge(eventDraft({ eventOn: "issueAssigned", eventTracker: "linear" }))).toBeNull();
    expect(eventForge(eventDraft({ eventOn: "serviceCrashed" }))).toBeNull();
    expect(eventForge(defaultJobDraft())).toBeNull();
  });
});

describe("event schedules", () => {
  it("write only the chosen event's filter, and atMost only when it isn't the default", () => {
    const draft = eventDraft({
      eventOn: "ciFailed",
      eventBranches: "main, release, main",
      eventServices: "api",
    });
    expect(buildJobPayload(draft).schedule).toEqual({ on: "ciFailed", branches: ["main", "release"] });
    expect(buildJobPayload({ ...draft, eventAtMost: "day" }).schedule).toEqual({
      on: "ciFailed",
      branches: ["main", "release"],
      atMost: "day",
    });
    expect(buildJobPayload({ ...draft, eventOn: "serviceCrashed" }).schedule).toEqual({
      on: "serviceCrashed",
      services: ["api"],
    });
  });

  it("read back into the editor as they were written", () => {
    const draft = payloadToDraft({
      label: "Watch docs",
      schedule: { on: "agentFinished", from: "docs-site", atMost: "day" },
      run: { prompt: "Review what changed." },
    });
    expect(draft.scheduleKind).toBe("event");
    expect(draft.eventOn).toBe("agentFinished");
    expect(draft.eventFrom).toBe("docs-site");
    expect(draft.eventAtMost).toBe("day");
    expect(buildJobPayload(draft).schedule).toEqual({ on: "agentFinished", from: ["docs-site"], atMost: "day" });
  });

  it("say what starts the job", () => {
    expect(describeDraftSchedule(eventDraft({ eventBranches: "main" }))).toBe("When CI fails on main");
    expect(formatSchedule({ mode: "event", on: "serviceCrashed", services: ["api", "worker"], atMost: "commit" })).toBe(
      "When api or worker crashes",
    );
    expect(formatSchedule({ mode: "event", on: "serviceCrashed", atMost: "commit" })).toBe("When a service crashes");
    expect(formatSchedule({ mode: "event", on: "agentFinished", from: ["a", "b", "c"], atMost: "day" })).toBe(
      "When an agent finishes in a, b or c, once a day",
    );
    const schedule = draftToSchedule(eventDraft({}));
    expect(describeFirstRun(schedule)).toEqual({ first: "Runs when CI fails" });
  });

  it("take the branch a pull request goes into", () => {
    const draft = eventDraft({ eventOn: "prReviewed", eventBranches: "main", eventServices: "api" });
    expect(buildJobPayload(draft).schedule).toEqual({ on: "prReviewed", branches: ["main"] });
    expect(buildJobPayload({ ...draft, eventOn: "prOpened" }).schedule).toEqual({ on: "prOpened", branches: ["main"] });
    const read = payloadToDraft({ schedule: { on: "prOpened", branches: "main" }, run: { prompt: "Review it." } });
    expect([read.eventOn, read.eventBranches]).toEqual(["prOpened", "main"]);
    expect(formatSchedule({ mode: "event", on: "prReviewed", atMost: "commit" })).toBe("When a PR gets a review");
    expect(formatSchedule({ mode: "event", on: "prReviewed", branches: ["main", "dev"], atMost: "day" })).toBe(
      "When a PR into main or dev gets a review, once a day",
    );
    expect(formatSchedule({ mode: "event", on: "prOpened", branches: ["main"], atMost: "commit" })).toBe(
      "When a PR into main is opened",
    );
    expect(describeFirstRun(draftToSchedule({ ...draft, eventBranches: "" }))).toEqual({
      first: "Runs when a PR gets a review",
    });
  });

  it("count by what the event is about", () => {
    const first = (on: JobEventKind) => eventLimitOptions(on)[0];
    expect(first("ciFailed")).toEqual({ value: "commit", label: "Once per commit" });
    expect(first("prReviewed")).toEqual({ value: "commit", label: "Once per review" });
    expect(first("prOpened")).toEqual({ value: "commit", label: "Once per PR" });
    expect(first("mailReceived")).toEqual({ value: "commit", label: "Once per email" });
  });

  it("narrow an email by its Gmail search and account, and say so", () => {
    const draft = eventDraft({
      eventOn: "mailReceived",
      eventSearch: "  from:northwind   has:attachment ",
      eventAccount: " Personal ",
      eventBranches: "main",
    });
    const schedule = buildJobPayload(draft).schedule;
    expect(schedule).toEqual({ on: "mailReceived", search: "from:northwind has:attachment", account: "Personal" });
    expect(describeDraftSchedule(draft)).toBe(
      "When an email arrives in Personal matching from:northwind has:attachment",
    );
    expect(buildJobPayload({ ...draft, eventSearch: "", eventAccount: "" }).schedule).toEqual({ on: "mailReceived" });
    expect(describeFirstRun(draftToSchedule({ ...draft, eventAccount: "" }))).toEqual({
      first: "Runs when an email arrives matching from:northwind has:attachment",
    });
    const read = payloadToDraft({ label: "Invoices", schedule, run: { prompt: "Book it." } });
    expect([read.eventOn, read.eventSearch, read.eventAccount]).toEqual([
      "mailReceived",
      "from:northwind has:attachment",
      "Personal",
    ]);
  });

  it("refuse an action an agent's finish would start", () => {
    const draft = eventDraft({ eventOn: "agentFinished", runMode: "action", action: "claude" });
    expect(validateJobDraft(draft)).toBe("An agent finishing can start a prompt or a command, not an action.");
    expect(validateJobDraft({ ...draft, eventOn: "ciFailed" })).toBeNull();
  });

  it("ask a global email automation where it runs", () => {
    const draft = eventDraft({ eventOn: "mailReceived", everyProject: true });
    expect(validateJobDraft(draft)).toBe(
      "An email starts one run: pick the projects this automation runs in, or run it on its own.",
    );
    expect(validateJobDraft({ ...draft, everyProject: false })).toBeNull();
  });

  it("write an issue event's labels, tracker and team, and read them back", () => {
    const draft = eventDraft({
      eventOn: "issueLabeled",
      eventLabels: "agent, good first fix",
      eventTracker: "linear",
      eventTeam: " eng ",
      eventBranches: "main",
    });
    const schedule = buildJobPayload(draft).schedule;
    expect(schedule).toEqual({
      on: "issueLabeled",
      labels: ["agent", "good first fix"],
      tracker: "linear",
      team: "ENG",
    });
    const read = payloadToDraft({ label: "Fix issues", schedule, run: { prompt: "Fix it." } });
    expect([read.eventOn, read.eventLabels, read.eventTracker, read.eventTeam]).toEqual([
      "issueLabeled",
      "agent, good first fix",
      "linear",
      "ENG",
    ]);
    const repo = eventDraft({ eventOn: "issueAssigned", eventLabels: "agent", eventTeam: "ENG" });
    expect(buildJobPayload(repo).schedule).toEqual({ on: "issueAssigned" });
  });

  it("say which issues start the job", () => {
    expect(formatSchedule({ mode: "event", on: "issueLabeled", labels: ["agent", "bug"], atMost: "commit" })).toBe(
      "When an issue gets the agent or bug label",
    );
    expect(formatSchedule({ mode: "event", on: "issueAssigned", tracker: "linear", team: "ENG", atMost: "day" })).toBe(
      "When an issue is assigned to me in Linear's ENG team, once a day",
    );
    expect(eventLimitOptions("issueLabeled")[0].label).toBe("Once per issue");
  });

  it("ask for a label, and where a global Linear automation runs", () => {
    expect(validateJobDraft(eventDraft({ eventOn: "issueLabeled" }))).toBe("Pick the label an issue gets.");
    const linear = eventDraft({ eventOn: "issueAssigned", eventTracker: "linear", everyProject: true });
    expect(validateJobDraft(linear)).toBe(
      "A Linear issue starts one run: pick the projects this automation runs in, or run it on its own.",
    );
    expect(validateJobDraft({ ...linear, eventTracker: "" })).toBeNull();
  });

  it("split typed names on commas and drop blanks and repeats", () => {
    expect(splitNames(" main,, release ,main ")).toEqual(["main", "release"]);
  });
});
