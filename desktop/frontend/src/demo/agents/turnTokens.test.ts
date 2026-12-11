import { describe, expect, it } from "vitest";
import { demoConversation, forgetSession, recordPrompt, recordStep } from "./transcript";
import { demoTurn, demoUsage } from "./turnTokens";

describe("a demo turn's tokens", () => {
  it("grow with each step on the turn's prompt, and fill the context meter", () => {
    const id = "tokens-session";
    recordPrompt(id, "Fix it", 1000, demoTurn("claude", "Fable 5", "high"));
    recordStep(id, { kind: "text", text: "Looking at the failing test." }, 2000);
    const once = demoConversation(id)[0];
    recordStep(id, { kind: "text", text: "Fixed." }, 3000);
    const twice = demoConversation(id)[0];
    expect(once.kind === "prompt" && once.turn).toMatchObject({ model: "claude-fable-5", effort: "high" });
    const out = (item: typeof once) => (item.kind === "prompt" ? item.turn?.tokens?.outputTokens ?? 0 : 0);
    expect(out(twice)).toBeGreaterThan(out(once));
    const usage = demoUsage(demoConversation(id), "claude");
    expect(usage).toMatchObject({ window: 200_000 });
    expect(usage!.left).toBeLessThan(100);
    expect(usage!.cost).toBeGreaterThan(0);
    forgetSession(id);
  });

  it("names no model for an agent without a transcript to read", () => {
    expect(demoTurn("gemini", "gemini-3.1-pro")).toBeUndefined();
    expect(demoTurn("codex", "gpt-6-astra", "max")).toEqual({ model: "gpt-6-astra", effort: "max" });
    expect(demoTurn("opencode", "anthropic/fable-5")).toEqual({ model: "claude-fable-5" });
    expect(demoTurn("opencode", "openai/gpt-6-astra")).toEqual({ model: "gpt-6-astra" });
  });
});
