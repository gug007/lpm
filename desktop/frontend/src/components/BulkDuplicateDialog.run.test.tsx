// @vitest-environment happy-dom
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => {
  const never = () => new Promise(() => {});
  const installed = { claude: true, codex: true, gemini: true, opencode: false };
  return { installed, get: (prop: string) => (prop === "CheckAICLIs" ? async () => installed : never) };
});
vi.mock("../../bridge/commands", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : bridge.get(String(prop))) }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : () => () => {}) }));

vi.mock("../store/settings", async (actual) => ({
  ...(await actual<typeof import("../store/settings")>()),
  getSettings: () => ({ duplicateRunMode: "action", duplicateActionName: "codex", duplicateRunSectionOpen: true }),
  saveSettings: () => {},
}));

import {
  all,
  click,
  confirmed,
  count,
  editors,
  named,
  render,
  rowButtons,
  rows,
  seed,
  type,
  setUpDialogPage,
  write,
} from "./bulkDuplicateTesting";

setUpDialogPage();

const press = (text: string, at = 0) => act(async () => named(text).at(at)!.click());
const page = () => document.body.textContent!;
const setCount = (value: string) => type(count(), value);
const confirmButton = () => all<HTMLButtonElement>("button").find((b) => /^(Create|Run \d)/.test(b.textContent!))!;
const prompts = () => confirmed.mock.lastCall![1].tasksPerCopy.map(([t]) => t && "prompt" in t && t.prompt);

describe("what each copy runs", () => {
  it("is named on its row, and follows the shared run", async () => {
    await render();
    await setCount("3");
    expect(rows()).toEqual(["Codex", "Codex", "Codex"]);
    await press("Nothing");
    expect(rows()).toEqual(["Nothing", "Nothing", "Nothing"]);
    await press("Action");
    await click(rowButtons()[1]);
    expect(page()).toContain("Starts Codex, like every copy without a choice of its own.");
    await press("Nothing");
    expect(rows()).toEqual(["Codex", "Nothing", "Codex"]);
    expect(rowButtons().map((b) => b.className.includes("accent-cyan"))).toEqual([false, true, false]);
    await press("Same as the rest");
    expect(rows()).toEqual(["Codex", "Codex", "Codex"]);
  });
});

describe("the confirm button", () => {
  it("says a copy is made and what starts in it", async () => {
    await render();
    expect(confirmButton().textContent).toBe("Create copy and start Codex");
    await setCount("3");
    expect(confirmButton().textContent).toBe("Create 3 copies and start Codex");
    await press("Codex", -1);
    await press("Run Tests");
    expect(confirmButton().textContent).toBe("Create 3 copies and run");
    await press("Nothing");
    expect(confirmButton().textContent).toBe("Create 3 copies");
    await setCount("1");
    expect(confirmButton().textContent).toBe("Create 1 copy");
  });

  it("says worktree in the New worktree dialog", async () => {
    await render({ mode: "worktree" });
    expect(confirmButton().textContent).toBe("Create worktree and start Codex");
    await setCount("2");
    expect(confirmButton().textContent).toBe("Create 2 worktrees and start Codex");
  });
});

describe("a task for every copy", () => {
  it("is offered only for several copies with an agent", async () => {
    await render();
    expect(named("One each")).toHaveLength(0);
    await setCount("2");
    expect(named("One each")).toHaveLength(1);
    await press("Nothing");
    expect(named("One each")).toHaveLength(0);
  });

  it("sends each copy only its own, and nothing to a blank one", async () => {
    await render();
    await setCount("3");
    await write(editors()[0], "Fix the login");
    await press("One each");
    expect(editors().map((e) => e.textContent)).toEqual(["Fix the login", "", ""]);
    expect(document.activeElement).toBe(editors()[1]);
    await write(editors()[1], "Add dark mode");
    await click(confirmButton());
    expect(prompts()).toEqual(["Fix the login", "Add dark mode", undefined]);
    expect(confirmed.mock.lastCall![1].tasksPerCopy[2]).toMatchObject([{ kind: "action", actionName: "codex" }]);
    expect(confirmed.mock.lastCall![2].taskEach).toBe(true);
  });

  it("is the one its row's editor shows, both ways", async () => {
    await render();
    await setCount("2");
    await press("One each");
    await click(rowButtons()[1]);
    const inRow = () => editors()[0];
    await write(editors()[2], "Add dark mode");
    expect(inRow().textContent).toBe("Add dark mode");
    await write(inRow(), "Add dark mode and a test");
    expect(editors()[2].textContent).toBe("Add dark mode and a test");
    await click(confirmButton());
    expect(prompts()).toEqual([undefined, "Add dark mode and a test"]);
  });

  it("goes back to one task without losing either", async () => {
    await render();
    await setCount("2");
    await write(editors()[0], "Everyone does this");
    await press("One each");
    await write(editors()[1], "Only the second");
    await press("Same task");
    expect(editors().map((e) => e.textContent)).toEqual(["Everyone does this"]);
    await click(confirmButton());
    expect(prompts()).toEqual(["Everyone does this", "Everyone does this"]);
    await press("One each");
    expect(editors().map((e) => e.textContent)).toEqual(["Everyone does this", "Only the second"]);
  });

  it("has Enter go on to the next blank one before it makes the copies", async () => {
    await render();
    await setCount("2");
    await press("One each");
    const enter = (el: HTMLElement) =>
      act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    await write(editors()[0], "First");
    await enter(editors()[0]);
    expect(confirmed).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(editors()[1]);
    await write(editors()[1], "Second");
    await enter(editors()[1]);
    expect(prompts()).toEqual(["First", "Second"]);
  });
});

describe("racing another agent", () => {
  const menus = () => all<HTMLButtonElement>('button[title^="Model and level"]');
  const labels = () => all<HTMLInputElement>('input[placeholder="Auto-named"]').map((l) => l.value);

  it("starts the picked agent and model in that copy, on the same prompt", async () => {
    await render({ seed });
    await click(menus()[0]);
    await press("Codex");
    expect(menus()[0].textContent).toBe("Codex");
    expect(labels()[0]).toBe("shop-codex");
    expect(rows()).toEqual(["Codex", "Claude"]);
    await press("GPT-6 Astra");
    expect(menus()[0].textContent).toBe("GPT-6 Astra");
    expect(labels()[0]).toBe("shop-gpt-6-astra");
    await click(confirmButton());
    expect(confirmed.mock.lastCall![1].tasksPerCopy).toEqual([
      [{ kind: "action", actionName: "codex", prompt: "Add dark mode", launchModel: { model: "gpt-6-astra", effort: "" } }],
      [{ kind: "action", actionName: "claude", prompt: "Add dark mode", launchModel: { model: "", effort: "" } }],
    ]);

    await press("Claude", -1);
    expect(rows()).toEqual(["Claude", "Claude"]);
    expect(menus()[0].textContent).toBe("Same model");
  });

  it("keeps the menu for a run set to another agent in its row", async () => {
    await render({ seed });
    await click(rowButtons()[1]);
    await press("Action", -1);
    await press("Claude", -1);
    await press("Codex", -1);
    expect(menus()).toHaveLength(2);
    expect(menus()[1].textContent).toBe("Codex");
  });

  it("offers no choice of agent when run 1's is the only one", async () => {
    Object.assign(bridge.installed, { codex: false });
    await render({ seed });
    await click(menus()[0]);
    expect(document.querySelector('[aria-label="Agent"]')).toBeNull();
    Object.assign(bridge.installed, { codex: true });
  });
});
