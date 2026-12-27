import { describe, expect, it } from "vitest";
import { refusedPick, unusedPick } from "./refusedPick";
import type { ActionInfo } from "./types";

const runs = (cmd: string, type = "terminal", label = "Fix") => ({ name: "fix", label, cmd, type }) as ActionInfo;
const pick = (model: string, effort = "") => ({ model, effort });

describe("refusedPick", () => {
  it("lets through what the agent takes", () => {
    expect(refusedPick(pick("opus", "max"), runs("claude --permission-mode auto"))).toBeNull();
    expect(refusedPick(pick("opus", "ultracode"), runs("claude"))).toBeNull();
    expect(refusedPick(pick("gpt-6-astra", "ultra"), runs("cd web && codex --yolo"))).toBeNull();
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

describe("unusedPick", () => {
  it("is said only of a tab whose agent was still running", () => {
    const tab = { id: "shop-1", reused: true };
    expect(unusedPick(pick("opus"), { ...tab, busy: true })).toContain("keeps its own model and effort");
    expect(unusedPick(pick("opus"), { ...tab, busy: false })).toBeNull();
    expect(unusedPick(pick("opus"), { id: "shop-1", reused: false })).toBeNull();
    expect(unusedPick(pick("opus"), undefined)).toBeNull();
    expect(unusedPick(undefined, { ...tab, busy: true })).toBeNull();
  });
});
