import { describe, expect, it } from "vitest";
import { supportLaunchCommand } from "./supportLaunch";

describe("supportLaunchCommand", () => {
  it("starts Claude on a session it names, so its chat can be read at once", () => {
    expect(supportLaunchCommand({ cli: "claude", model: "", effort: "" }, "abc-123")).toBe(
      "claude --session-id abc-123",
    );
  });

  it("pins the picked model and level for this run only", () => {
    expect(supportLaunchCommand({ cli: "claude", model: "opus", effort: "xhigh" }, "abc-123")).toBe(
      "claude --model opus --effort xhigh --session-id abc-123",
    );
    expect(supportLaunchCommand({ cli: "codex", model: "gpt-5.5", effort: "high" }, null)).toBe(
      "codex -m gpt-5.5 -c model_reasoning_effort=high",
    );
  });

  it("pins a level on the agent's own model", () => {
    expect(supportLaunchCommand({ cli: "claude", model: "", effort: "low" }, "abc-123")).toBe(
      "claude --effort low --session-id abc-123",
    );
  });

  it("leaves the default model and level to the agent", () => {
    expect(supportLaunchCommand({ cli: "codex", model: "", effort: "" }, null)).toBe("codex");
    expect(supportLaunchCommand({ cli: "opencode", model: "", effort: "" }, null)).toBe("opencode");
  });
});
