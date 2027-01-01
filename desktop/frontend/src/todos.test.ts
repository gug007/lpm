import { describe, expect, it } from "vitest";
import { runState, runVerdict, strandedTodos } from "./todoRunWatch";
import {
  moveAnchor,
  placedTodos,
  openCount,
  readTodoTabRef,
  doneTodos,
  todoProjects,
  todoSections,
  todoTabRef,
  todoText,
  todoTitle,
  waitingTab,
  type Todo,
} from "./todos";

const todo = (over: Partial<Todo>): Todo => ({
  id: "a",
  project: "saas-app",
  text: "Fix it",
  status: "todo",
  agent: "",
  tab: "", session: "", ended: "finished", beganAt: 0, endedAt: 0, workedMs: 0,
  createdAt: 0,
  updatedAt: 0,
  runAt: 0,
  doneAt: 0,
  rank: 0,
  nextOn: "",
  cameUp: "",
  ...over,
});

describe("to-do text", () => {
  it("takes the first line as the title", () => {
    expect(todoTitle("Add retries to the webhook\n\nRetry 3 times with backoff.")).toBe("Add retries to the webhook");
  });

  it("puts a title and detail back together without repeating one", () => {
    expect(todoText("Title", "Detail")).toBe("Title\nDetail");
    expect(todoText("Same", "Same")).toBe("Same");
    expect(todoText("", "Just detail")).toBe("Just detail");
  });
});

describe("sections", () => {
  const items = [
    todo({ id: "1", status: "todo", createdAt: 1 }),
    todo({ id: "2", status: "todo", createdAt: 3 }),
    todo({ id: "3", status: "review", project: "api" }),
    todo({ id: "4", status: "done", doneAt: 10 }),
    todo({ id: "5", status: "todo", project: "" }),
  ];

  it("puts what needs review first and leaves out empty sections", () => {
    const sections = todoSections(items, { kind: "all" });
    expect(sections.map((s) => s.key)).toEqual(["review", "next"]);
    expect(sections[1].items.map((t) => t.id)).toEqual(["2", "1", "5"]);
  });

  it("puts one whose agent asks above everything, and keeps Running for those at work", () => {
    const running = [
      todo({ id: "asks", status: "running", updatedAt: 1 }),
      todo({ id: "works", status: "running", updatedAt: 2 }),
      ...items,
    ];
    const shape = (asking: string[]) =>
      todoSections(running, { kind: "all" }, new Set(asking)).map((s) => [s.key, s.items.map((t) => t.id)]);
    expect(shape(["asks"]).slice(0, 3)).toEqual([
      ["answer", ["asks"]],
      ["review", ["3"]],
      ["running", ["works"]],
    ]);
    expect(shape(["asks", "works"]).map(([key]) => key)).toEqual(["answer", "review", "next"]);
    expect(shape([]).slice(0, 2)).toEqual([
      ["review", ["3"]],
      ["running", ["works", "asks"]],
    ]);
  });

  it("filters by project and by the Inbox", () => {
    expect(todoSections(items, { kind: "project", name: "api" }).map((s) => s.key)).toEqual(["review"]);
    expect(todoSections(items, { kind: "inbox" })[0].items.map((t) => t.id)).toEqual(["5"]);
  });

  it("lists To do by place, the first three up next and the rest for later", () => {
    const ranked = ["d", "a", "c", "b"].map((id, rank) => todo({ id, rank }));
    const sections = todoSections(ranked, { kind: "all" });
    expect(sections.map((s) => [s.key, s.items.map((t) => t.id)])).toEqual([
      ["next", ["d", "a", "c"]],
      ["later", ["b"]],
    ]);
  });

  it("keeps a to-do waiting for its day out of Up next and out of the order you set", () => {
    const items = [todo({ id: "a", rank: 0 }), todo({ id: "b", rank: 1 }), todo({ id: "held", rank: 2, nextOn: "2026-12-29" })];
    expect(todoSections(items, { kind: "all" }).map((s) => [s.key, s.items.map((t) => t.id)])).toEqual([
      ["next", ["a", "b"]],
      ["later", ["held"]],
    ]);
    expect(placedTodos(items, { kind: "all" }).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("tells the week's done ones from those before it, latest first", () => {
    const day = 24 * 60 * 60 * 1000;
    const done = (id: string, doneAt: number) => todo({ id, status: "done", doneAt });
    const { week, earlier } = doneTodos([done("old", 10 * day), done("new", 29 * day), done("older", day), done("mid", 26 * day)], { kind: "all" }, 30 * day);
    expect(week.map((t) => t.id)).toEqual(["new", "mid"]);
    expect(earlier.map((t) => t.id)).toEqual(["old", "older"]);
  });

  it("counts open to-dos", () => {
    expect(openCount(items)).toBe(4);
    expect(openCount(items, { kind: "project", name: "saas-app" })).toBe(2);
  });

  it("orders projects as the sidebar does", () => {
    expect(todoProjects(items, ["api", "saas-app"])).toEqual(["api", "saas-app"]);
    expect(todoProjects(items, ["saas-app"])).toEqual(["saas-app", "api"]);
  });
});

describe("runs", () => {
  it("keeps the tab's project and id in one string", () => {
    expect(readTodoTabRef(todoTabRef("saas-app", "t-3"))).toEqual({ project: "saas-app", tab: "t-3" });
    expect(readTodoTabRef("")).toBeNull();
  });

  const running = todo({ status: "running", runAt: 0, tab: "saas-app|t-3" });

  it("waits for review once the agent finished or stopped", () => {
    expect(runVerdict(running, { state: "done", tabOpen: true, sawWork: true, sawOpen: true }, 1)).toEqual({ status: "review", ended: "finished" });
    expect(runVerdict(running, { state: "error", tabOpen: true, sawWork: false, sawOpen: true }, 1)).toEqual({ status: "review", ended: "error" });
    expect(runVerdict(running, { state: "idle", tabOpen: true, sawWork: true, sawOpen: true }, 1)).toEqual({ status: "review", ended: "finished" });
    expect(runVerdict(running, { state: "idle", tabOpen: true, sawWork: false, sawOpen: true }, 1)).toBeNull();
    expect(runVerdict(running, { state: "working", tabOpen: true, sawWork: true, sawOpen: true }, 1)).toBeNull();
  });

  it("takes a closed tab for a finished run, after a moment", () => {
    expect(runVerdict(running, { state: null, tabOpen: false, sawWork: false, sawOpen: true }, 1000)).toBeNull();
    expect(runVerdict(running, { state: null, tabOpen: false, sawWork: false, sawOpen: true }, 60_000)).toEqual({ status: "review", ended: "stopped" });
    expect(runVerdict(running, { state: null, tabOpen: null, sawWork: false, sawOpen: true }, 60_000)).toBeNull();
  });

  it("waits longer for a tab it never saw open, which may still be coming back", () => {
    const seen = { state: null, tabOpen: false, sawWork: false, sawOpen: false };
    expect(runVerdict(running, seen, 60_000)).toBeNull();
    expect(runVerdict(running, seen, 3 * 60_000)).toEqual({ status: "review", ended: "stopped" });
  });

  // A to-do sent at 100s to a tab that was open already.
  const RUN_AT = 100_000;

  it("doesn't take the tab's turn before the to-do for the run's", () => {
    expect(runState({ state: "done", since: 40_000, until: 60_000 }, RUN_AT, 101_000, false)).toBeNull();
    expect(runState({ state: "done", since: null, until: 60_000 }, RUN_AT, 101_000, false)).toBeNull();
    expect(runState({ state: "error", since: 60_000 }, RUN_AT, 101_000, false)).toBeNull();
  });

  it("takes the turn that began with the to-do", () => {
    expect(runState({ state: "working", since: 99_000 }, RUN_AT, 101_000, false)).toBe("working");
    expect(runState({ state: "done", since: 99_000, until: 160_000 }, RUN_AT, 161_000, true)).toBe("done");
    expect(runState({ state: "done", since: null, until: 160_000 }, RUN_AT, 161_000, false)).toBe("done");
    expect(runState({ state: "error", since: 130_000 }, RUN_AT, 131_000, true)).toBe("error");
  });

  it("trusts having seen the agent work over a clock that runs behind", () => {
    expect(runState({ state: "done", since: 70_000, until: 95_000 }, RUN_AT, 161_000, true)).toBe("done");
  });

  it("waits for the next turn when one was under way as the to-do was sent", () => {
    const underWay = { state: "done" as const, since: 40_000, until: 120_000 };
    expect(runState(underWay, RUN_AT, 125_000, true)).toBeNull();
    expect(runState(underWay, RUN_AT, 150_000, true)).toBe("done");
  });

  it("finds the to-dos waiting in a tab that was closed", () => {
    const waiting = todo({ id: "w", tab: "saas-app|t-3" });
    const elsewhere = todo({ id: "e", tab: "api|t-1" });
    const open = { "saas-app": { "t-1": "Claude" } };
    expect(strandedTodos([waiting, elsewhere, running, todo({ id: "p" })], open)).toEqual([waiting]);
    expect(strandedTodos([waiting], { "saas-app": { "t-3": "Claude" } })).toEqual([]);
  });

  it("reads as waiting in its tab until it runs", () => {
    expect(waitingTab(todo({ tab: "saas-app|t-3" }))).toEqual({ project: "saas-app", tab: "t-3" });
    expect(waitingTab(todo({}))).toBeNull();
    expect(waitingTab(running)).toBeNull();
  });

  it("goes back to To do when no tab ever opened", () => {
    expect(runVerdict(running, null, 60_000)).toBeNull();
    expect(runVerdict(running, null, 3 * 60_000)).toEqual({ status: "todo" });
    expect(runVerdict(todo({}), null, 3 * 60_000)).toBeNull();
  });
});

describe("moving a to-do", () => {
  const list = ["a", "b", "c"].map((id, rank) => todo({ id, rank }));

  it("anchors before the one it lands on, or after the last", () => {
    expect(moveAnchor(list, "c", 0)).toEqual({ before: "a" });
    expect(moveAnchor(list, "a", 1)).toEqual({ before: "c" });
    expect(moveAnchor(list, "a", 2)).toEqual({ after: "c" });
  });

  it("does nothing where it already is or for one not listed", () => {
    expect(moveAnchor(list, "b", 1)).toBeNull();
    expect(moveAnchor(list, "x", 0)).toBeNull();
  });
});
