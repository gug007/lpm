// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveNewTabMemory, loadNewTabMemory } from "./newTabPick";
import {
  lastTodoPlace,
  lastTodoTarget,
  rememberTodoPick,
  rememberTodoTarget,
  runHint,
  runWords,
  todoPick,
  watchTodoChoices,
} from "./todoRunChoices";
import { AI_CLI_OPTIONS } from "./types";

const model = (cli: string, at: number) =>
  AI_CLI_OPTIONS.find((o) => o.value === cli)!.models!.filter((m) => m.value)[at]!.value;

beforeEach(() => localStorage.clear());

describe("how a to-do runs", () => {
  it("starts from a new tab's model, then keeps its own for each agent", () => {
    const tabs = loadNewTabMemory();
    saveNewTabMemory({ ...tabs, claude: { agent: "claude", model: model("claude", 0), effort: "" } });
    expect(todoPick("claude").model).toBe(model("claude", 0));

    rememberTodoPick({ agent: "claude", model: model("claude", 1), effort: "" });
    expect(todoPick("claude").model).toBe(model("claude", 1));
    expect(loadNewTabMemory().claude.model).toBe(model("claude", 0));
    expect(todoPick("codex")).toEqual(tabs.codex);

    rememberTodoPick({ agent: "codex", model: model("codex", 0), effort: "" });
    expect(todoPick("claude").model).toBe(model("claude", 1));
  });

  it("reads a model no longer offered as the agent's default", () => {
    localStorage.setItem("lpm.todos.models", JSON.stringify({ claude: { model: "gone-1", effort: "gone" } }));
    expect(todoPick("claude")).toEqual({ agent: "claude", model: "", effort: "" });
    localStorage.setItem("lpm.todos.models", "not json");
    expect(todoPick("claude").agent).toBe("claude");
  });

  it("keeps the place, telling who watches; Run can't pick an open tab by itself", () => {
    const changed = vi.fn();
    const stop = watchTodoChoices(changed);
    expect([lastTodoTarget(), lastTodoPlace()]).toEqual(["here", "here"]);
    rememberTodoTarget("copy");
    expect([lastTodoTarget(), lastTodoPlace()]).toEqual(["copy", "copy"]);
    rememberTodoTarget("tab");
    expect([lastTodoTarget(), lastTodoPlace()]).toEqual(["tab", "here"]);
    expect(changed).toHaveBeenCalledTimes(2);
    stop();
  });

  it("names the place", () => {
    expect(runWords("here", "saas-app")).toBe("Run in saas-app");
    expect(runWords("copy", "saas-app")).toBe("Run in a duplicate of saas-app");
    expect(runHint("claude", "worktree", "saas-app")).toBe("Run with Claude Code in a new worktree");
  });
});
