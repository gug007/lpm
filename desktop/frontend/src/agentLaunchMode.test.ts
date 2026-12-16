import { describe, expect, it } from "vitest";
import { launchMode, pinLaunchMode } from "./agentLaunchMode";

describe("pinLaunchMode", () => {
  it("uses each CLI's own flag, right after its name", () => {
    expect(pinLaunchMode("claude --model opus", "plan")).toBe("claude --permission-mode plan --model opus");
    expect(pinLaunchMode("gemini", "acceptEdits")).toBe("gemini --approval-mode auto_edit");
  });

  it("replaces the mode already on the command", () => {
    expect(pinLaunchMode("claude --permission-mode auto --chrome", "plan")).toBe("claude --permission-mode plan --chrome");
    expect(pinLaunchMode("claude --permission-mode=auto", "acceptEdits")).toBe("claude --permission-mode acceptEdits");
    expect(pinLaunchMode("gemini -y --approval-mode yolo", "plan")).toBe("gemini --approval-mode plan");
  });

  it("overrules a command that skips every question", () => {
    expect(pinLaunchMode("claude --dangerously-skip-permissions --resume abc", "plan")).toBe(
      "claude --permission-mode plan --resume abc",
    );
    expect(pinLaunchMode("gemini --yolo", "plan")).toBe("gemini --approval-mode plan");
  });

  it("finds a path-qualified CLI after other commands", () => {
    expect(pinLaunchMode("cd web && /usr/local/bin/claude", "plan")).toBe(
      "cd web && /usr/local/bin/claude --permission-mode plan",
    );
  });

  it("leaves everything else as it was", () => {
    expect(pinLaunchMode("claude --permission-mode auto", undefined)).toBe("claude --permission-mode auto");
    expect(pinLaunchMode("codex", "plan")).toBe("codex");
    expect(pinLaunchMode("npm run dev", "plan")).toBe("npm run dev");
  });
});

describe("launchMode", () => {
  it("takes only the modes lpm offers", () => {
    expect(launchMode("plan")).toBe("plan");
    expect(launchMode("")).toBeUndefined();
    expect(launchMode("bypassPermissions")).toBeUndefined();
  });
});
