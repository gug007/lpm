import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ GetProject: vi.fn(async (_name: string): Promise<unknown> => null) }));
vi.mock("../bridge/commands", async (importOriginal) => ({ ...(await importOriginal<object>()), ...bridge }));

import { useAppStore } from "./store/app";
import type { ActionInfo } from "./types";
import { unusedPrompt, unusedTaskPrompt } from "./unusedPrompt";

const piped = `git log | claude -p "Sum this up"`;
const action = (cmd: string, type = "terminal", label = "Sum up") =>
  ({ name: "sum", label, cmd, type }) as ActionInfo;
const said = `The prompt wasn't used: "Sum up" can't take one.`;

describe("unusedPrompt", () => {
  it("is quiet when the prompt is used or none was given", () => {
    expect(unusedPrompt({ prompt: "Go" }, action("claude"))).toBeNull();
    expect(unusedPrompt({ prompt: "y" }, action("./setup.sh"))).toBeNull();
    expect(unusedPrompt({ prompt: " " }, action(piped))).toBeNull();
    expect(unusedPrompt({}, action(piped))).toBeNull();
  });

  it("says so for an agent that can't be handed it, and what opens no terminal", () => {
    expect(unusedPrompt({ prompt: "Go" }, action(piped))).toBe(said);
    expect(unusedPrompt({ prompt: "Go" }, action("claude", "background"))).toBe(said);
    expect(unusedPrompt({ prompt: "Go", agentOnly: true }, action("npm test"))).toBe(said);
    expect(unusedPrompt({ prompt: ["Go", " /a.png "] }, { cmd: piped, type: "terminal" })).toBe(
      "The prompt wasn't used: the command can't take one.",
    );
  });
});

describe("unusedTaskPrompt", () => {
  beforeEach(() => useAppStore.setState({ projects: [{ name: "shop", actions: [action(piped)] }] as never }));

  it("looks the task's action up in the project, then in its config", async () => {
    const task = { kind: "action", prompt: "Go" } as const;
    expect(await unusedTaskPrompt("shop", { ...task, actionName: "sum" })).toBe(said);
    bridge.GetProject.mockResolvedValueOnce({ name: "shop", actions: [{ ...action(piped, "terminal", "New"), name: "new" }] });
    expect(await unusedTaskPrompt("shop", { ...task, actionName: "new" })).toBe(
      `The prompt wasn't used: "New" can't take one.`,
    );
    expect(await unusedTaskPrompt("shop", { ...task, actionName: "gone" })).toBeNull();
    expect(await unusedTaskPrompt("shop", { kind: "command", command: "claude", prompt: "Go" })).toBeNull();
  });
});
