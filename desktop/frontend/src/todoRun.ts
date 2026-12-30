import { makeCopyForTask } from "./copyForTask";
import { errorText } from "./errorText";
import { toast } from "./notifications/toast";
import { startPromptInNewTab } from "./sendToNewTab";
import { useAppStore } from "./store/app";
import { findTodo, updateTodo } from "./store/todos";
import { readTodoTabRef, todoTabRef, todoTitle, type Todo } from "./todos";
import { lastTodoAgent, lastTodoPlace, todoPick, type TodoPlace } from "./todoRunChoices";
import { AI_CLI_OPTIONS } from "./types";

export { errorText };

// Runs a to-do: its agent opens in a new tab of `project` (the to-do's own, or
// a copy made for it), named after the to-do, with the to-do as the first
// prompt. The to-do shows Running until that agent finishes its turn.
async function runTodo(todo: Todo, agent: string, project = todo.project): Promise<boolean> {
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
  const cli = AI_CLI_OPTIONS.find((o) => o.value === agent) ?? AI_CLI_OPTIONS[0];
  startPromptInNewTab(project, { ...todoPick(cli.value), label: todoTitle(todo.text), todoId: todo.id }, todo.text, {});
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

// Runs it in its project, or in a new duplicate or worktree of it so the
// project itself stays as it is.
export async function runTodoIn(todo: Todo, agent: string, place: TodoPlace): Promise<boolean> {
  if (place === "here" || !todo.project) return runTodo(todo, agent);
  const copy = await makeCopyForTask(todo.project, place, todoTitle(todo.text).slice(0, 40));
  return copy ? runTodo(todo, agent, copy) : false;
}

// Runs it where a to-do ran last: what Run does when no place is picked.
export function runTodoAsUsual(todo: Todo, agent: string): Promise<boolean> {
  return runTodoIn(todo, agent, lastTodoPlace());
}

// Runs a to-do once more where it ran, in a new tab.
export function runTodoAgain(todo: Todo): Promise<boolean> {
  const ran = readTodoTabRef(todo.tab)?.project;
  const there = ran !== undefined && useAppStore.getState().projects.some((p) => p.name === ran);
  return runTodo(todo, todo.agent || lastTodoAgent(), there ? ran : todo.project);
}

// Runs several waiting to-dos at once, each in a duplicate of its own project
// made for it, so they work side by side.
export async function runTodosApart(todos: Todo[], agent: string): Promise<void> {
  for (const todo of todos) await runTodoIn(todo, agent, "copy");
}
