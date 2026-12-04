import { describe, expect, it } from "vitest";
import { runsAsShell } from "./composerShell";

describe("runsAsShell", () => {
  it("is a message that starts with ! to an agent that runs those in its shell", () => {
    expect(runsAsShell("claude", "!npm test")).toBe(true);
    expect(runsAsShell("codex", "!")).toBe(true);
    expect(runsAsShell("opencode", "! ls")).toBe(true);
  });

  it("is nothing else: the ! later on, a space before it, or another program", () => {
    expect(runsAsShell("claude", " !npm test")).toBe(false);
    expect(runsAsShell("claude", "run !npm test")).toBe(false);
    expect(runsAsShell("", "!npm test")).toBe(false);
    expect(runsAsShell(null, "!npm test")).toBe(false);
    expect(runsAsShell("aider", "!npm test")).toBe(false);
  });
});
