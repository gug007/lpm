import { describe, expect, it } from "vitest";
import { nextPick, type AgentPick } from "./supportPick";

const saved: AgentPick = { cli: "claude", model: "opus", effort: "high" };

describe("nextPick", () => {
  it("keeps the level across models that take it", () => {
    expect(nextPick({ cli: "claude", model: "opus", effort: "ultracode" }, { model: "fable" }, saved)).toEqual({
      cli: "claude",
      model: "fable",
      effort: "ultracode",
    });
  });

  it("drops a level the new model doesn't take", () => {
    expect(nextPick({ cli: "claude", model: "opus", effort: "ultracode" }, { model: "haiku" }, saved).effort).toBe("");
    expect(nextPick({ cli: "codex", model: "gpt-6-sol", effort: "ultra" }, { model: "gpt-5.5" }, saved).effort).toBe("");
  });

  it("starts another agent on its own defaults, and the default agent on the saved pick", () => {
    const codex = nextPick(saved, { cli: "codex" }, saved);
    expect(codex).toEqual({ cli: "codex", model: "", effort: "" });
    expect(nextPick(codex, { cli: "claude" }, saved)).toEqual(saved);
  });

  it("leaves the pick alone when the same agent is picked again", () => {
    const now: AgentPick = { cli: "claude", model: "sonnet", effort: "max" };
    expect(nextPick(now, { cli: "claude" }, saved)).toEqual(now);
  });
});
