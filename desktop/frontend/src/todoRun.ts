import { makeCopyForTask } from "./copyForTask";
import { toast } from "./notifications/toast";
import { newTabAgent, startPromptInNewTab } from "./sendToNewTab";
import { useAppStore } from "./store/app";
import { findTodo, updateTodo } from "./store/todos";
import { readTodoTabRef, todoTabRef, todoTitle, type Todo } from "./todos";
import { AI_CLI_OPTIONS } from "./types";

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Runs a to-do: its agent opens in a new tab of `project` (the to-do's own, or
// a copy made for it), named after the to-do, with the to-do as the first
// prompt. The to-do shows Running until that agent finishes its turn.
export async function runTodo(todo: Todo, agent: string, project = todo.project): Promise<boolean> {
  if (!project) {
    toast.error("Pick a project for this to-do first.");
    return false;
  }
  try {
    await updateTodo(todo.id, { status: "running", agent, tab: "" });
  } catch (e) {
    toast.error(`Couldn't run the to-do: ${errorText(e)}`);
    return false;
  }
  const { launch } = newTabAgent(agent);
  startPromptInNewTab(project, { ...launch, label: todoTitle(todo.text), todoId: todo.id }, todo.text, {});
  return true;
}

// Runs a to-do in an agent tab that's already open: `send` puts it to the
// agent, and the to-do shows Running on that tab until the agent finishes.
export async function runTodoInTab(
  todo: Todo,
  project: string,
  tab: string,
  agent: string,
  send: (text: string) => boolean,
): Promise<boolean> {
  return send(todo.text) && markTodoRunning(todo.id, project, tab, agent);
}

export async function markTodoRunning(id: string, project: string, tab: string, agent: string): Promise<boolean> {
  try {
    await updateTodo(id, { status: "running", agent, tab: todoTabRef(project, tab) });
    return true;
  } catch (e) {
    toast.error(`Couldn't mark the to-do as running: ${errorText(e)}`);
    return false;
  }
}

// The tab a running to-do's agent opened in, once it has one.
export async function attachTodoTab(id: string, tab: string): Promise<void> {
  if (findTodo(id)?.status !== "running") return;
  await updateTodo(id, { tab }).catch(() => undefined);
}

export async function setTodoStatus(todo: Todo, status: Todo["status"]): Promise<void> {
  try {
    await updateTodo(todo.id, { status });
  } catch (e) {
    toast.error(`Couldn't change the to-do: ${errorText(e)}`);
  }
}

const AGENT_KEY = "lpm.todos.agent";

// The agent a to-do runs with when none is picked: the one picked last.
export function lastTodoAgent(): string {
  try {
    const saved = localStorage.getItem(AGENT_KEY);
    if (saved && AI_CLI_OPTIONS.some((o) => o.value === saved)) return saved;
  } catch {
    /* storage can be off */
  }
  return AI_CLI_OPTIONS[0].value;
}

const agentWatchers = new Set<() => void>();

export function watchTodoAgent(onChange: () => void): () => void {
  agentWatchers.add(onChange);
  return () => agentWatchers.delete(onChange);
}

export function rememberTodoAgent(agent: string): void {
  try {
    localStorage.setItem(AGENT_KEY, agent);
  } catch {
    /* storage can be off */
  }
  agentWatchers.forEach((w) => w());
}

export type TodoPlace = "here" | "copy" | "worktree";

// Runs it in its project, or in a new duplicate or worktree of it so the
// project itself stays as it is.
export async function runTodoIn(todo: Todo, agent: string, place: TodoPlace): Promise<boolean> {
  if (place === "here" || !todo.project) return runTodo(todo, agent);
  const copy = await makeCopyForTask(todo.project, place, todoTitle(todo.text).slice(0, 40));
  return copy ? runTodo(todo, agent, copy) : false;
}

// Runs several waiting to-dos at once, each in a duplicate of its own project
// made for it, so they work side by side.
export async function runTodosApart(todos: Todo[], agent: string): Promise<void> {
  for (const todo of todos) await runTodoIn(todo, agent, "copy");
}

// Puts the tab its agent ran in on screen.
export function openTodoTab(todo: Todo): void {
  const ref = readTodoTabRef(todo.tab);
  if (ref) useAppStore.getState().focusProjectTerminal(ref.project, ref.tab);
}
