import { describe, expect, it } from "vitest";
import { metaParts, tokenCount } from "./replyMeta";

const tokens = {
  inputTokens: 1_201_000,
  cachedInputTokens: 1_200_000,
  cacheCreationInputTokens: 0,
  cacheReadInputTokens: 1_200_000,
  outputTokens: 18_400,
  reasoningTokens: 0,
  totalTokens: 1_219_400,
};

describe("metaParts", () => {
  it("names the model and level, and says the tokens, cost and time", () => {
    const at = new Date(2026, 11, 3, 20, 5).getTime();
    const parts = metaParts("claude", { turn: { model: "claude-fable-5-2", effort: "high", tokens }, at }).map((p) => p.text);
    expect(parts[0]).toBe("Fable 5.2");
    expect(parts[1]).toBe("High");
    expect(parts[2]).toBe("18k tokens");
    expect(parts[3]).toMatch(/^\$\d+\.\d\d$/);
    expect(parts).toHaveLength(5);
  });

  it("names any maker's model OpenCode runs, with no cost", () => {
    const texts = (model: string) =>
      metaParts("opencode", { turn: { model, effort: "high", tokens } }).map((p) => p.text);
    expect(texts("claude-fable-5-2")).toEqual(["Fable 5.2", "High", "18k tokens"]);
    expect(texts("big-pickle")).toEqual(["big-pickle", "High", "18k tokens"]);
  });

  it("says only what it knows", () => {
    expect(metaParts("codex", {}).length).toBe(0);
    expect(metaParts("codex", { turn: { model: "gpt-6-astra" } }).map((p) => p.text)).toHaveLength(1);
  });
});

describe("tokenCount", () => {
  it("rounds to what's worth reading", () => {
    expect(tokenCount(950)).toBe("950");
    expect(tokenCount(1_840)).toBe("1.8k");
    expect(tokenCount(61_234)).toBe("61k");
    expect(tokenCount(1_200_000)).toBe("1.2M");
  });
});
