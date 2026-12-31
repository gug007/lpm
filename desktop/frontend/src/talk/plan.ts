import { findParentProject, projectDisplayName } from "../components/ProjectNameDisplay";
import { peerSlugOf } from "../peer/markers";
import { AI_CLI_OPTIONS, type ProjectInfo } from "../types";

export type TalkPlace = "copy" | "worktree" | "here";
// A new agent with a task, a prompt for an agent already open in a tab,
// services and actions in order, a to-do saved for later, or several of
// those from one sentence, run in order.
export type TalkKind = "agent" | "send" | "steps" | "todo" | "parts";
// "done": once the tab's agent finishes the turn it's on.
export type TalkWhen = "now" | "done" | "at";
export type TalkRepeat = "" | "daily" | "weekdays" | "weekly";
export type TalkVerb = "start" | "stop" | "restart" | "action";

export interface TalkStep {
  do: TalkVerb;
  project: string;
  // Empty for every service the project has.
  services: string[];
  action: string;
  // The action's button label.
  label: string;
  // The command the action runs, as its config has it, or that a click opens a
  // page instead. A host that predates them sends neither.
  cmd?: string;
  page?: boolean;
}

// What the Talk button made of one sentence (talkplan.rs, PROTOCOL.md "Talk").
// `project` is "" until the owner says which one was meant; `tab` is the open
// tab's historyKey a "send" plan goes to; `at` is epoch ms for `when` "at".
// A "todo" plan's `label` is its title; `todo` is the saved to-do an "agent"
// plan runs. `model` and `effort` are a new agent's ("" for the CLI's default),
// `nextOn` the day a to-do comes up, and a "parts" plan's plans are in `parts`,
// each with the projects it could mean in `candidates` while it names none.
export interface TalkPlan {
  kind: TalkKind;
  project: string;
  where: TalkPlace;
  agent: string;
  prompt: string;
  label: string;
  tab: string;
  when: TalkWhen;
  at: number;
  repeat: TalkRepeat;
  steps: TalkStep[];
  todo: string;
  model: string;
  effort: string;
  nextOn: string;
  parts?: TalkPlan[];
  candidates?: string[];
}

// What's on screen when the sentence is said: "here" and "this agent".
export interface TalkFocus {
  project: string;
  tab: string;
}

// What a question was answered with: a sentence, the details under it, and
// the words to read aloud.
export interface TalkAnswer {
  title: string;
  lines: string[];
  say: string;
}

// An agent's tab open on this computer, which a sentence may send to.
export interface TalkTab {
  key: string;
  project: string;
  label: string;
  agent: string;
}

export type TalkReply =
  | { ok: true; plan: TalkPlan; candidates: string[]; tabs: TalkTab[] }
  | { ok: true; answer: TalkAnswer }
  | { ok: false; error: string; unsupported: boolean };

export interface TalkProjectOption {
  name: string;
  label: string;
  parent: string;
  services: string[];
  actions: { name: string; label: string; cmd: string; page: boolean }[];
}

export interface TalkAgentOption {
  id: string;
  label: string;
  models?: { value: string; label: string; efforts: { value: string; label: string }[] }[];
}

export interface TalkPlaceOption {
  id: TalkPlace;
  // The first row's title while this place is picked.
  label: string;
  // The place in the menu that changes it.
  choice: string;
}

export const WHICH_PROJECT = "Which project?";

// Every kind of plan this window shows, sent with each sentence.
export const TALK_CAN = ["send", "steps", "when", "todo", "parts", "answer", "model", "day"];

export const TALK_AGENTS: TalkAgentOption[] = AI_CLI_OPTIONS.map((cli) => ({ id: cli.value, label: cli.label }));

export const TALK_PLACES: TalkPlaceOption[] = [
  { id: "here", label: "In", choice: "In the project" },
  { id: "copy", label: "Duplicate", choice: "In a duplicate" },
  { id: "worktree", label: "Worktree", choice: "In a worktree" },
];

export const TALK_VERBS: { id: TalkVerb; label: string }[] = [
  { id: "start", label: "Start" },
  { id: "stop", label: "Stop" },
  { id: "restart", label: "Restart" },
];

const BLANK: TalkPlan = {
  kind: "agent",
  project: "",
  where: "here",
  agent: "",
  prompt: "",
  label: "",
  tab: "",
  when: "now",
  at: 0,
  repeat: "",
  steps: [],
  todo: "",
  model: "",
  effort: "",
  nextOn: "",
};

// `machines` names each paired computer by slug, so a project that lives on
// one reads apart from this computer's project of the same name.
export function talkProjects(projects: ProjectInfo[], machines: Record<string, string>): TalkProjectOption[] {
  return projects.map((p) => {
    const parent = findParentProject(p, projects);
    const machine = machines[peerSlugOf(p.name) ?? ""];
    const label = projectDisplayName(p, parent);
    return {
      name: p.name,
      label: machine ? `${label} on ${machine}` : label,
      parent: parent?.name ?? "",
      services: (p.allServices ?? []).map((s) => s.name),
      actions: (p.actions ?? []).map((a) => ({ name: a.name, label: a.label, cmd: a.cmd ?? "", page: a.type === "app" })),
    };
  });
}

export function talkAgentLabel(id: string): string {
  return TALK_AGENTS.find((a) => a.id === id)?.label ?? id;
}

export function talkProjectLabel(name: string, projects: TalkProjectOption[]): string {
  return projects.find((p) => p.name === name)?.label ?? name;
}

export function talkPlaceLabel(where: TalkPlace): string {
  return TALK_PLACES.find((p) => p.id === where)?.label ?? where;
}

export function talkVerbLabel(verb: TalkVerb): string {
  return verb === "action" ? "Run" : (TALK_VERBS.find((v) => v.id === verb)?.label ?? verb);
}

// The tab a "send" plan goes to, as the sidebar and its strip name it.
export function talkTabLabel(key: string, tabs: TalkTab[], projects: TalkProjectOption[]): string {
  const tab = tabs.find((t) => t.key === key);
  if (!tab) return "Which agent?";
  return `${talkProjectLabel(tab.project, projects)} · ${tab.label || talkAgentLabel(tab.agent)}`;
}

export function talkPlanReady(plan: TalkPlan): boolean {
  if (plan.kind === "parts") return (plan.parts ?? []).length > 0 && (plan.parts ?? []).every(talkPlanReady);
  if (plan.kind === "steps") return plan.steps.length > 0;
  if (plan.kind === "send") return plan.tab !== "" && plan.prompt.trim() !== "";
  if (plan.kind === "todo") return (plan.label + plan.prompt).trim() !== "";
  return plan.project !== "" && plan.prompt.trim() !== "";
}

// The projects the owner picks from: the ones the sentence could have meant
// first, then every other in sidebar order.
export function talkProjectChoices(projects: TalkProjectOption[], candidates: string[]): TalkProjectOption[] {
  const first = candidates.flatMap((name) => projects.filter((p) => p.name === name));
  return [...first, ...projects.filter((p) => !candidates.includes(p.name))];
}

// A plan as the backend wrote it, with anything an older one left out filled in.
export function fullTalkPlan(raw: Partial<TalkPlan>): TalkPlan {
  const plan: TalkPlan = { ...BLANK, ...raw, steps: raw.steps ?? [] };
  if (raw.parts) plan.parts = raw.parts.map(fullTalkPlan);
  return plan;
}

// The plans a plan runs: its parts, or itself.
export function talkPlanParts(plan: TalkPlan): TalkPlan[] {
  return plan.kind === "parts" ? (plan.parts ?? []) : [plan];
}

export function readTalkReply(raw: unknown): TalkReply {
  const r = (raw ?? {}) as Partial<{
    ok: boolean;
    plan: Partial<TalkPlan>;
    candidates: string[];
    tabs: TalkTab[];
    answer: Partial<TalkAnswer>;
    error: string;
    unsupported: boolean;
  }>;
  if (r.ok && r.answer) {
    const { title = "", lines = [], say = "" } = r.answer;
    return { ok: true, answer: { title, lines, say: say || title } };
  }
  if (r.ok && r.plan) return { ok: true, plan: fullTalkPlan(r.plan), candidates: r.candidates ?? [], tabs: r.tabs ?? [] };
  return { ok: false, error: r.error || "Couldn't make a plan.", unsupported: r.unsupported === true };
}
