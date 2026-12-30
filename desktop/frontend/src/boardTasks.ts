import { GitShowPrefix } from "../bridge/commands";
import { useAppStore } from "./store/app";
import { useBoardTasks } from "./store/boardTasks";
import { addTodo, moveTodo } from "./store/todos";
import { runTodoIn } from "./todoRun";
import { rememberTodoAgent, type TodoPlace } from "./todoRunChoices";
import type { Todo } from "./todos";

// How long a started task keeps its own card while its agent has none yet. An
// agent that hasn't reported by then is left to To-dos, which shows it Running.
const START_SHOWN_MS = 60 * 1000;

/** Saves a task as a to-do, just before `before`: the first one up next. */
export async function addBoardTask(project: string, text: string, before: string | undefined): Promise<Todo> {
  const todo = await addTodo(project, text);
  await putFirst(todo, before);
  return todo;
}

/** Saves a task as a to-do and starts an agent on it. It keeps the top of Up
 *  next in case the agent can't start. */
export async function runBoardTask(
  project: string,
  text: string,
  agent: string,
  before: string | undefined,
): Promise<void> {
  const todo = await addTodo(project, text);
  void runBoardTodo(todo, agent);
  await putFirst(todo, before);
}

// Saved either way, so one that can't be moved stays where To-dos put it.
async function putFirst(todo: Todo, before: string | undefined): Promise<void> {
  if (before) await moveTodo(todo.id, { before }).catch(() => undefined);
}

/** Starts an agent on a to-do, in a worktree of its own unless `place` says
 *  otherwise, so what runs side by side on the board never shares a checkout. */
export async function runBoardTodo(todo: Todo, agent: string, place: TodoPlace = "worktree"): Promise<void> {
  if (todo.id in useBoardTasks.getState().starts) return;
  rememberTodoAgent(agent);
  noteStart(todo.id, agent, place);
  let started = false;
  try {
    const where = place === "worktree" ? await ownPlace(todo.project) : place;
    noteStart(todo.id, agent, where);
    started = await runTodoIn(todo, agent, where);
  } finally {
    if (started) setTimeout(() => dropStart(todo.id), START_SHOWN_MS);
    else dropStart(todo.id);
  }
}

// A worktree needs the project to be a repository's own folder. Any other gets
// a duplicate, and one on an SSH host, which can't be copied, runs the task itself.
async function ownPlace(name: string): Promise<TodoPlace> {
  const project = useAppStore.getState().projects.find((p) => p.name === name);
  if (!project || project.isRemote) return "here";
  const prefix = await GitShowPrefix(project.root).catch(() => null);
  return prefix === "" ? "worktree" : "copy";
}

function noteStart(id: string, agent: string, place: TodoPlace): void {
  useBoardTasks.setState((s) => ({ starts: { ...s.starts, [id]: { agent, place } } }));
}

function dropStart(id: string): void {
  useBoardTasks.setState((s) => {
    const { [id]: _, ...starts } = s.starts;
    return { starts };
  });
}
