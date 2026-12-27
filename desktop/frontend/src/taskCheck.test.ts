import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ GetProject: vi.fn(async (_name: string): Promise<unknown> => null) }));
vi.mock("../bridge/commands", async (importOriginal) => ({ ...(await importOriginal<object>()), ...bridge }));

import { useAppStore } from "./store/app";
import { checkTask } from "./taskCheck";
import type { ActionInfo } from "./types";

const piped = `git log | claude -p "Sum this up"`;
const action = (name: string, label: string, cmd: string) => ({ name, label, cmd, type: "terminal" }) as ActionInfo;
const launchModel = { model: "opus", effort: "" };

beforeEach(() =>
  useAppStore.setState({
    projects: [{ name: "shop", actions: [action("sum", "Sum up", piped), action("test", "Test", "npm test")] }] as never,
  }),
);

describe("checkTask", () => {
  it("looks the task's action up in the project, then in its config", async () => {
    const task = { kind: "action", prompt: "Go" } as const;
    expect((await checkTask("shop", { ...task, actionName: "sum" })).warning).toBe(
      `The prompt wasn't used: "Sum up" can't take one.`,
    );
    bridge.GetProject.mockResolvedValueOnce({ name: "shop", actions: [action("new", "New", piped)] });
    expect((await checkTask("shop", { ...task, actionName: "new" })).warning).toBe(
      `The prompt wasn't used: "New" can't take one.`,
    );
    expect(await checkTask("shop", { ...task, actionName: "gone" })).toEqual({});
  });

  it("says when the agent can't start on the model asked for", async () => {
    const task = { kind: "action", actionName: "test" } as const;
    expect((await checkTask("shop", { ...task, launchModel })).error).toContain(`"Test"`);
    expect((await checkTask("shop", task)).error).toBeNull();
  });

  it("has nothing to say of a task that uses all it was given", async () => {
    expect(await checkTask("shop", { kind: "command", command: "claude", prompt: "Go", launchModel })).toEqual({
      warning: null,
      error: null,
    });
  });
});
