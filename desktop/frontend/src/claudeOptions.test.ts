import { describe, expect, it } from "vitest";
import { claudeOptionsToKeep } from "./claudeOptions";
import { commandWords } from "./commandWords";

const kept = (args: string) => claudeOptionsToKeep(commandWords(args)).join(" ");

describe("claudeOptionsToKeep", () => {
  it("keeps how the agent works", () => {
    for (const args of [
      "--permission-mode plan --model opus",
      "--dangerously-skip-permissions --effort high",
      `--append-system-prompt "Answer in French" --add-dir ../api ../web`,
      `--allowedTools "Bash(git log:*)" Read --verbose`,
      "--model=opus --settings=./s.json",
    ]) {
      expect(kept(args)).toBe(args);
    }
  });

  it("drops the prompt, wherever it is", () => {
    expect(kept(`"fix the build" --model opus`)).toBe("--model opus");
    expect(kept(`--model opus "fix the build"`)).toBe("--model opus");
    expect(kept(`--verbose fix`)).toBe("--verbose");
    expect(kept(`--model=opus fix it`)).toBe("--model=opus");
  });

  it("drops the session the launch named, and options it doesn't know", () => {
    expect(kept("--session-id 1 --model opus")).toBe("--model opus");
    expect(kept("-c --fork-session --permission-mode plan")).toBe("--permission-mode plan");
    expect(kept("--worktree feature --brand-new value --ide")).toBe("--ide");
  });
});
