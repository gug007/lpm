import { beforeEach, describe, expect, it } from "vitest";
import { refusedPick, refusedTaskPick } from "./refusedPick";
import { useAppStore } from "./store/app";
import type { ActionInfo } from "./types";

const runs = (cmd: string, type = "terminal", label = "Fix") => ({ name: "fix", label, cmd, type }) as ActionInfo;
const pick = (model: string, effort = "") => ({ model, effort });

describe("refusedPick", () => {
  it("lets through what the agent takes", () => {
    expect(refusedPick(pick("opus", "max"), runs("claude --permission-mode auto"))).toBeNull();
    expect(refusedPick(pick("opus", "ultracode"), runs("claude"))).toBeNull();
    expect(refusedPick(pick("gpt-6-astra", "ultra"), runs("cd web && codex --yolo"))).toBeNull();
    expect(refusedPick(undefined, runs("npm test"))).toBeNull();
    expect(refusedPick(pick(""), runs("npm test"))).toBeNull();
  });

  it("lets a model through that lpm doesn't know, on any level", () => {
    expect(refusedPick(pick("opus[1m]", "xhigh"), runs("claude"))).toBeNull();
    expect(refusedPick(pick("gpt-9", "ultra"), runs("codex"))).toBeNull();
    expect(refusedPick(pick("", "ultra"), runs("codex"))).toBeNull();
  });

  it("says when nothing would use it", () => {
    const neither = `a model and effort can only be set for Claude Code and Codex, and "Fix" doesn't start either in a terminal`;
    expect(refusedPick(pick("opus"), runs("npm test"))).toBe(neither);
    expect(refusedPick(pick("", "high"), runs("gemini"))).toBe(neither);
    expect(refusedPick(pick("opus"), runs("claude -p hi", "background"))).toBe(neither);
    expect(refusedPick(pick("opus"), { cmd: "make", type: "terminal" })).toContain("and the command doesn't start");
  });

  it("names the other agent's model, and the levels there are", () => {
    expect(refusedPick(pick("opus"), runs("codex"))).toBe(`Opus is a model of Claude Code, and "Fix" starts Codex`);
    expect(refusedPick(pick("opus", "ultra"), runs("claude"))).toBe(
      `Claude Code Opus has no effort "ultra". It takes low, medium, high, xhigh, max, ultracode`,
    );
    expect(refusedPick(pick("gpt-5.5", "max"), runs("codex"))).toContain(`Codex GPT-5.5 has no effort "max"`);
    expect(refusedPick(pick("", "extreme"), runs("claude"))).toContain(`Claude Code has no effort "extreme"`);
  });
});

describe("refusedTaskPick", () => {
  beforeEach(() => useAppStore.setState({ projects: [{ name: "shop", actions: [runs("npm test")] }] as never }));

  it("looks up what the task runs", async () => {
    const launchModel = pick("opus");
    expect(await refusedTaskPick("shop", { kind: "action", actionName: "fix", launchModel })).toContain(`"Fix"`);
    expect(await refusedTaskPick("shop", { kind: "action", actionName: "fix" })).toBeNull();
    expect(await refusedTaskPick("shop", { kind: "command", command: "claude", launchModel })).toBeNull();
  });
});
