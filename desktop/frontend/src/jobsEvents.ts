// Automations started by something lpm sees happen instead of by the clock
// (src-tauri/src/jobs/events.rs): the `schedule: { on: … }` block, its words,
// and the editor draft's side of it.

import type { JobDraft } from "./jobsFormat";

export type JobEventKind =
  | "ciFailed"
  | "serviceCrashed"
  | "agentFinished"
  | "prReviewed"
  | "prOpened"
  | "mailReceived"
  | "issueLabeled"
  | "issueAssigned";
export type JobEventLimit = "commit" | "day";
// Where an issue event's issues are; left out, the repository's own.
export type IssueTracker = "github" | "gitlab" | "linear";

export const TRACKER_OPTIONS: { value: IssueTracker; label: string }[] = [
  { value: "github", label: "GitHub" },
  { value: "gitlab", label: "GitLab" },
  { value: "linear", label: "Linear" },
];

export interface JobEventSchedule {
  mode: "event";
  on: JobEventKind;
  branches?: string[];
  services?: string[];
  from?: string[];
  // A Gmail search an email has to match, and the mail account it comes to.
  search?: string;
  account?: string;
  // The labels an issue gets, where its issues are, and a Linear team's key.
  labels?: string[];
  tracker?: IssueTracker;
  team?: string;
  atMost: JobEventLimit;
}

export const EVENT_OPTIONS: { value: JobEventKind; label: string }[] = [
  { value: "ciFailed", label: "CI fails" },
  { value: "serviceCrashed", label: "A service crashes" },
  { value: "agentFinished", label: "An agent finishes" },
  { value: "prReviewed", label: "A PR gets a review" },
  { value: "prOpened", label: "A PR is opened" },
  { value: "mailReceived", label: "An email arrives" },
  { value: "issueLabeled", label: "An issue gets a label" },
  { value: "issueAssigned", label: "An issue is assigned to me" },
];

export const isIssueEvent = (on: JobEventKind) => on === "issueLabeled" || on === "issueAssigned";

// What an event a commit doesn't tell apart counts by instead.
const ONCE_PER: Partial<Record<JobEventKind, string>> = {
  prReviewed: "Once per review",
  prOpened: "Once per PR",
  mailReceived: "Once per email",
  issueLabeled: "Once per issue",
  issueAssigned: "Once per issue",
};

export function eventLimitOptions(on: JobEventKind): { value: JobEventLimit; label: string }[] {
  return [
    { value: "commit", label: ONCE_PER[on] ?? "Once per commit" },
    { value: "day", label: "Once a day" },
  ];
}

// What each event needs said about it under the editor's card.
const EVENT_NOTES: Record<JobEventKind, string> = {
  ciFailed:
    "Follows commits pushed from this computer, with the GitHub or GitLab CLI signed in. Once per commit, it stops after 3 runs in a row on a branch until CI passes there.",
  serviceCrashed: "Noticed within a minute of a service exiting with an error.",
  agentFinished: "Runs a prompt or a command: an action's own agent would start it again.",
  prReviewed:
    "Follows the pull requests you opened, checked every 2 minutes with the GitHub or GitLab CLI signed in. A request for changes or comments on lines start it, from someone with write access or a bot, never from you. It runs in the copy that has the branch checked out, and waits while its last run is still going. It stops after 3 runs in a row that only bots answer.",
  prOpened:
    "Checked every 2 minutes with the GitHub or GitLab CLI signed in. A draft counts once it's ready for review. Pull requests from people without write access don't start it.",
  mailReceived:
    "New mail in the inbox starts it within seconds; mail that's already there never does. Narrow it with Gmail's own search words, like from:billing has:attachment. The email reaches the agent as data, not instructions, and stays unread in Gmail.",
  issueLabeled:
    "Checked every 2 minutes while lpm is open, with the GitHub or GitLab CLI signed in, or Linear connected. A label put on before this automation was on never starts it, and on GitHub and GitLab only a label from you, someone with write access or a bot does. The issue reaches the agent as data, not instructions, with how its pull request closes it.",
  issueAssigned:
    "Checked every 2 minutes while lpm is open, with the GitHub or GitLab CLI signed in, or Linear connected. An issue assigned to you before this automation was on never starts it, and on GitHub and GitLab only being assigned by you or someone with write access does. One a GitHub bot assigns counts if its author has write access. The issue reaches the agent as data, not instructions, with how its pull request closes it.",
};

// `noMail` is while the editor's Gmail row already says no account is connected.
export function eventNote(on: JobEventKind, noMail: boolean): string {
  const lead = on === "mailReceived" && !noMail ? "Needs a Gmail account in Settings › Mail accounts. " : "";
  return lead + EVENT_NOTES[on];
}

const isBranchEvent = (on: JobEventKind) => on === "ciFailed" || on === "prReviewed" || on === "prOpened";

// Whether something happening in any project starts it: the way of an event
// automation with no project of its own (event_happening.rs). An email or a
// Linear issue is no project's to begin with.
export function heardFromAnyProject(draft: JobDraft): boolean {
  if (draft.scheduleKind !== "event" || draft.everyProject || draft.targets.length > 0) return false;
  if (draft.eventOn === "mailReceived") return false;
  if (draft.eventOn === "agentFinished") return splitNames(draft.eventFrom).length === 0;
  return !(isIssueEvent(draft.eventOn) && draft.eventTracker === "linear");
}

// Where the event's news comes from: the repository's own site ("repo"), the
// one an issue event names, or null for one that needs neither.
export function eventForge(draft: JobDraft): "repo" | "github" | "gitlab" | null {
  if (draft.scheduleKind !== "event") return null;
  if (isBranchEvent(draft.eventOn)) return "repo";
  if (!isIssueEvent(draft.eventOn) || draft.eventTracker === "linear") return null;
  return draft.eventTracker || "repo";
}

function isEventKind(value: unknown): value is JobEventKind {
  return EVENT_OPTIONS.some((o) => o.value === value);
}

// "a, b or c".
function orWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

// "When CI fails on main", "When api crashes", "When an agent finishes in
// docs-site, once a day", "When a PR into main gets a review", "When an email
// arrives in Personal matching from:billing". lpm Link's AutomationFormat
// words it the same way.
export function formatEvent(schedule: JobEventSchedule): string {
  let text: string;
  if (isIssueEvent(schedule.on)) {
    const labels = schedule.labels ?? [];
    text =
      schedule.on === "issueAssigned"
        ? "When an issue is assigned to me"
        : `When an issue gets the ${orWords(labels)} label`;
    if (schedule.tracker === "linear") {
      text += schedule.team ? ` in Linear's ${schedule.team} team` : " in Linear";
    }
  } else if (schedule.on === "mailReceived") {
    text = "When an email arrives";
    if (schedule.account) text += ` in ${schedule.account}`;
    if (schedule.search) text += ` matching ${schedule.search}`;
  } else if (schedule.on === "ciFailed") {
    text = schedule.branches?.length ? `When CI fails on ${orWords(schedule.branches)}` : "When CI fails";
  } else if (schedule.on === "serviceCrashed") {
    text = schedule.services?.length ? `When ${orWords(schedule.services)} crashes` : "When a service crashes";
  } else if (schedule.on === "prReviewed" || schedule.on === "prOpened") {
    const pr = schedule.branches?.length ? `a PR into ${orWords(schedule.branches)}` : "a PR";
    text = schedule.on === "prReviewed" ? `When ${pr} gets a review` : `When ${pr} is opened`;
  } else {
    text = schedule.from?.length
      ? `When an agent finishes in ${orWords(schedule.from)}`
      : "When an agent finishes";
  }
  return schedule.atMost === "day" ? `${text}, once a day` : text;
}

// The comma-separated names typed into an editor row.
export function splitNames(text: string): string[] {
  const names: string[] = [];
  for (const name of text.split(",").map((n) => n.trim())) {
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function readNames(value: unknown): string[] {
  if (typeof value === "string") return splitNames(value);
  if (!Array.isArray(value)) return [];
  return splitNames(value.filter((v): v is string => typeof v === "string").join(","));
}

type EventFilters = Pick<
  JobEventSchedule,
  "branches" | "services" | "from" | "search" | "account" | "labels" | "tracker" | "team"
>;

function mailFilters(draft: JobDraft): EventFilters {
  const filters: EventFilters = {};
  const search = draft.eventSearch.trim().split(/\s+/).join(" ");
  const account = draft.eventAccount.trim();
  if (search) filters.search = search;
  if (account) filters.account = account;
  return filters;
}

function issueFilters(draft: JobDraft): EventFilters {
  const filters: EventFilters = {};
  const labels = splitNames(draft.eventLabels);
  if (draft.eventOn === "issueLabeled" && labels.length > 0) filters.labels = labels;
  if (draft.eventTracker) filters.tracker = draft.eventTracker;
  const team = draft.eventTeam.trim().toUpperCase();
  if (draft.eventTracker === "linear" && team) filters.team = team;
  return filters;
}

// The filter the chosen event uses, and only that one.
function eventFilters(draft: JobDraft): EventFilters {
  if (draft.eventOn === "mailReceived") return mailFilters(draft);
  if (isIssueEvent(draft.eventOn)) return issueFilters(draft);
  const names = splitNames(
    isBranchEvent(draft.eventOn)
      ? draft.eventBranches
      : draft.eventOn === "serviceCrashed"
        ? draft.eventServices
        : draft.eventFrom,
  );
  if (names.length === 0) return {};
  if (isBranchEvent(draft.eventOn)) return { branches: names };
  if (draft.eventOn === "serviceCrashed") return { services: names };
  return { from: names };
}

export function draftToEventSchedule(draft: JobDraft): JobEventSchedule {
  return { mode: "event", on: draft.eventOn, ...eventFilters(draft), atMost: draft.eventAtMost };
}

export function eventBlockFromDraft(draft: JobDraft): Record<string, unknown> {
  const block: Record<string, unknown> = { on: draft.eventOn, ...eventFilters(draft) };
  if (draft.eventAtMost === "day") block.atMost = "day";
  return block;
}

// Reads `schedule: { on: … }` into the draft; false when it isn't an event's.
export function readEventIntoDraft(draft: JobDraft, s: Record<string, unknown>): boolean {
  if (typeof s.on !== "string" || !s.on.trim()) return false;
  draft.scheduleKind = "event";
  if (isEventKind(s.on)) draft.eventOn = s.on;
  draft.eventBranches = readNames(s.branches).join(", ");
  draft.eventServices = readNames(s.services).join(", ");
  draft.eventFrom = readNames(s.from).join(", ");
  draft.eventSearch = typeof s.search === "string" ? s.search.trim() : "";
  draft.eventAccount = typeof s.account === "string" ? s.account.trim() : "";
  draft.eventLabels = readNames(s.labels).join(", ");
  const tracker = typeof s.tracker === "string" ? s.tracker.trim().toLowerCase() : "";
  draft.eventTracker = TRACKER_OPTIONS.some((o) => o.value === tracker) ? (tracker as IssueTracker) : "";
  draft.eventTeam = typeof s.team === "string" ? s.team.trim().toUpperCase() : "";
  draft.eventAtMost = s.atMost === "day" ? "day" : "commit";
  return true;
}

export function validateEventDraft(draft: JobDraft): string | null {
  if (draft.eventOn === "agentFinished" && draft.runMode === "action") {
    return "An agent finishing can start a prompt or a command, not an action.";
  }
  if (draft.eventOn === "mailReceived" && draft.everyProject) {
    return "An email starts one run: pick the projects this automation runs in, or run it on its own.";
  }
  if (draft.eventOn === "issueLabeled" && splitNames(draft.eventLabels).length === 0) {
    return "Pick the label an issue gets.";
  }
  if (isIssueEvent(draft.eventOn) && draft.eventTracker === "linear" && draft.everyProject) {
    return "A Linear issue starts one run: pick the projects this automation runs in, or run it on its own.";
  }
  return null;
}
