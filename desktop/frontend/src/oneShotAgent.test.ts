import { describe, expect, it } from "vitest";
import { isOneShotAgent } from "./oneShotAgent";

describe("isOneShotAgent", () => {
  it.each([
    "claude -p",
    "claude --model opus --print",
    "cd app && FOO=1 claude -p --output-format json",
    "codex exec",
    "codex e --full-auto",
    "codex -m gpt-6-sol exec --skip-git-repo-check",
    "codex -c 'model_reasoning_effort=\"high\"' exec",
    "codex --full-auto review",
    "gemini --yolo -p",
    "opencode run --model x/y",
  ])("is true for %s", (cmd) => {
    expect(isOneShotAgent(cmd)).toBe(true);
  });

  it.each([
    "claude",
    "claude --append-system-prompt 'never use -p here'",
    "claude; mkdir -p out",
    "codex",
    "codex -p review",
    "codex resume exec",
    "gemini -i",
    "opencode",
    "opencode --agent run",
    "npm run dev -p 3000",
  ])("is false for %s", (cmd) => {
    expect(isOneShotAgent(cmd)).toBe(false);
  });
});
