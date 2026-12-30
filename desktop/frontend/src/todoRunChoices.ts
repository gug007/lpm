import { agentName } from "./agentHandoff";
import { readLocalJson } from "./localJson";
import { loadNewTabMemory, resolveNewTabPick, type NewTabPick } from "./newTabPick";
import { AI_CLI_OPTIONS, type AICLI } from "./types";

// How a to-do runs when nothing else is said: the agent picked last, the model
// and level picked last for each agent, and the place. Kept on this computer, apart from what new
// tabs start with.

export type TodoPlace = "here" | "copy" | "worktree";
// "tab": a tab that's already open, picked when it's sent.
export type TodoTarget = TodoPlace | "tab";

const AGENT_KEY = "lpm.todos.agent";
const PICKS_KEY = "lpm.todos.models";
const PLACE_KEY = "lpm.todos.place";
const TARGETS: TodoTarget[] = ["here", "copy", "worktree", "tab"];

const watchers = new Set<() => void>();

export function watchTodoChoices(onChange: () => void): () => void {
  watchers.add(onChange);
  return () => watchers.delete(onChange);
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be off */
  }
  watchers.forEach((w) => w());
}

/** The agent a to-do runs with when none is picked: the one picked last. */
export function lastTodoAgent(): AICLI {
  const saved = read(AGENT_KEY);
  return (AI_CLI_OPTIONS.find((o) => o.value === saved) ?? AI_CLI_OPTIONS[0]).value;
}

export function rememberTodoAgent(agent: string): void {
  write(AGENT_KEY, agent);
}

type SavedPicks = Record<string, object | undefined>;

const savedPicks = () =>
  readLocalJson<SavedPicks>(PICKS_KEY, (saved) => (saved && typeof saved === "object" ? (saved as SavedPicks) : undefined), {});

/** The model and level a to-do starts `agent` on: those picked last for a
 *  to-do, else for a new tab. */
export function todoPick(agent: AICLI): NewTabPick {
  const own = savedPicks()[agent];
  return own ? resolveNewTabPick(agent, own) : loadNewTabMemory()[agent];
}

export function rememberTodoPick({ agent, model, effort }: NewTabPick): void {
  write(PICKS_KEY, JSON.stringify({ ...savedPicks(), [agent]: { model, effort } }));
}

/** Where the panel offers to run a to-do: the place picked last. */
export function lastTodoTarget(): TodoTarget {
  const saved = read(PLACE_KEY);
  return TARGETS.find((t) => t === saved) ?? "here";
}

export function rememberTodoTarget(target: TodoTarget): void {
  write(PLACE_KEY, target);
}

/** Where Run starts a to-do without asking. An open tab has to be picked, so
 *  after one Run goes back to a new tab in the project. */
export function lastTodoPlace(): TodoPlace {
  const target = lastTodoTarget();
  return target === "tab" ? "here" : target;
}

function inPlace(place: TodoPlace, project: string): string {
  if (place === "copy") return `in a duplicate of ${project}`;
  return place === "worktree" ? "in a new worktree" : `in ${project}`;
}

/** Run's words for a place: "Run in a duplicate of saas-app". */
export const runWords = (place: TodoPlace, project: string) => `Run ${inPlace(place, project)}`;

/** The hint of a Run that names only its agent. */
export const runHint = (agent: string, place: TodoPlace, project: string) =>
  `Run with ${agentName(agent)} ${inPlace(place, project)}`;
