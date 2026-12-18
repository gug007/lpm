import { describe, expect, it } from "vitest";
import { supportLaunchCommand } from "./supportLaunch";

describe("supportLaunchCommand", () => {
  it("starts Claude on a session it names, so its chat can be read at once", () => {
    expect(supportLaunchCommand("claude", "", "abc-123")).toBe("claude --session-id abc-123");
  });

  it("pins the picked model for this run only", () => {
    expect(supportLaunchCommand("claude", "opus", "abc-123")).toBe("claude --model opus --session-id abc-123");
    expect(supportLaunchCommand("codex", "gpt-5", null)).toMatch(/^codex .*gpt-5/);
  });

  it("leaves the default model to the agent", () => {
    expect(supportLaunchCommand("codex", "", null)).toBe("codex");
    expect(supportLaunchCommand("opencode", "", null)).toBe("opencode");
  });
});
