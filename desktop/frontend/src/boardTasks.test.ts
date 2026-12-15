// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as string[]);
const gitPrefix = vi.hoisted(() => ({ answer: async (): Promise<string> => "" }));
vi.mock("../bridge/commands", () => ({ GitShowPrefix: () => gitPrefix.answer() }));
vi.mock("./store/app", () => ({
  useAppStore: {
    getState: () => ({
      projects: [
        { name: "api", root: "/p/api", isRemote: false },
        { name: "box", root: "", isRemote: true },
      ],
    }),
  },
}));
vi.mock("./store/todos", () => ({
  addTodo: vi.fn(async (project: string, text: string) => {
    calls.push(`add ${project}: ${text}`);
    return { id: "new", project, text, status: "todo" };
  }),
  moveTodo: vi.fn(async (id: string, { before }: { before: string }) => void calls.push(`move ${id} before ${before}`)),
}));
const run = vi.hoisted(() => ({ answer: async (): Promise<boolean> => true }));
vi.mock("./todoRun", () => ({
  rememberTodoAgent: vi.fn(),
  runTodoIn: vi.fn((todo: { id: string }, agent: string, place: string) => {
    calls.push(`run ${todo.id} with ${agent} in ${place}`);
    return run.answer();
  }),
}));

import { addBoardTask, runBoardTask, runBoardTodo } from "./boardTasks";
import { useBoardTasks } from "./store/boardTasks";
import type { Todo } from "./todos";

const todo = (project: string) => ({ id: "t1", project, text: "Add retries" }) as Todo;
const starts = () => useBoardTasks.getState().starts;

beforeEach(() => {
  vi.useFakeTimers();
  calls.length = 0;
  gitPrefix.answer = async () => "";
  run.answer = async () => true;
  useBoardTasks.setState({ starts: {} });
});

describe("a new task", () => {
  it("is saved at the top of Up next", async () => {
    await addBoardTask("api", "Add retries", "first");
    expect(calls).toEqual(["add api: Add retries", "move new before first"]);
  });

  it("can run at once, shown as starting from the moment it's saved", async () => {
    await runBoardTask("api", "Add retries", "codex", undefined);
    expect(starts()).toEqual({ new: { agent: "codex", place: "worktree" } });
    await vi.waitFor(() => expect(calls).toEqual(["add api: Add retries", "run new with codex in worktree"]));
  });
});

describe("runBoardTodo", () => {
  it.each([
    ["the repository's own folder", "api", async () => "", "worktree"],
    ["a folder inside a repository", "api", async () => "packages/api/", "copy"],
    ["no repository", "api", () => Promise.reject(new Error("not a git repository")), "copy"],
    ["an SSH host", "box", async () => "", "here"],
  ])("runs in what a project can have: %s", async (_, project, prefix, place) => {
    gitPrefix.answer = prefix;
    await runBoardTodo(todo(project), "claude");
    expect(calls).toEqual([`run t1 with claude in ${place}`]);
  });

  it("goes where it's told", async () => {
    await runBoardTodo(todo("api"), "claude", "here");
    expect(calls).toEqual(["run t1 with claude in here"]);
  });

  it("keeps its place in Working for a minute, and can't be started twice", async () => {
    await runBoardTodo(todo("api"), "claude");
    await runBoardTodo(todo("api"), "claude");
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(59_000);
    expect(starts()).toHaveProperty("t1");
    vi.advanceTimersByTime(1_000);
    expect(starts()).toEqual({});
  });

  it("goes back to Up next at once when it can't start", async () => {
    run.answer = async () => false;
    await runBoardTodo(todo("api"), "claude");
    expect(starts()).toEqual({});
  });
});
