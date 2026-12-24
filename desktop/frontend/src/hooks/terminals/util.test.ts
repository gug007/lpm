import { describe, expect, it } from "vitest";
import { configLaunchCmds, foldAgentPrompt, reuseLaunch } from "./util";

describe("configLaunchCmds", () => {
  it("keeps both commands for a resumable launch", () => {
    expect(
      configLaunchCmds({
        startCmd: "claude --session-id abc",
        resumeCmd: "claude --resume abc",
      }),
    ).toEqual({ startCmd: "claude --session-id abc", resumeCmd: "claude --resume abc" });
  });

  it("keeps an agent's startCmd before it has a resume command", () => {
    // Codex only learns its session id after launch; without the startCmd the
    // composer can't tell the tab runs Codex and offers no slash commands.
    expect(
      configLaunchCmds({ startCmd: `codex -c 'model_reasoning_effort="ultra"'`, resumeCmd: "" }),
    ).toEqual({ startCmd: `codex -c 'model_reasoning_effort="ultra"'` });
    expect(configLaunchCmds({ startCmd: "CODEX_HOME=/tmp/w codex", resumeCmd: "" })).toEqual({
      startCmd: "CODEX_HOME=/tmp/w codex",
    });
  });

  it("keeps nothing for other commands, so a restart doesn't re-run them", () => {
    expect(configLaunchCmds({ startCmd: "npm run dev", resumeCmd: "" })).toEqual({});
    expect(configLaunchCmds({ startCmd: "", resumeCmd: "" })).toEqual({});
  });
});

describe("foldAgentPrompt", () => {
  const withImage = ["match", " /tmp/a.png ", "in the header"];

  it("passes a one-shot agent its image prompt as the argument", () => {
    expect(foldAgentPrompt("claude -p", withImage)).toEqual({
      cmd: "claude -p 'match /tmp/a.png in the header'",
      prompt: undefined,
    });
    expect(foldAgentPrompt("codex exec", withImage)).toEqual({
      cmd: "codex exec 'match /tmp/a.png in the header'",
      prompt: undefined,
    });
  });

  it("keeps an image prompt to paste into an interactive agent", () => {
    expect(foldAgentPrompt("claude", withImage)).toEqual({ cmd: "claude", prompt: withImage });
  });

  it("folds a text prompt and leaves other commands alone", () => {
    expect(foldAgentPrompt("claude", "fix it now")).toEqual({ cmd: "claude 'fix it now'", prompt: undefined });
    expect(foldAgentPrompt("npm run dev", withImage)).toEqual({ cmd: "npm run dev", prompt: withImage });
  });
});

describe("reuseLaunch", () => {
  it("types the command again once the tab is back at a prompt", () => {
    expect(reuseLaunch("tail -f log", undefined, false)).toEqual({ cmd: "tail -f log", prompt: undefined });
  });

  it("types nothing into a run that is still going", () => {
    expect(reuseLaunch("tail -f log", undefined, true)).toEqual({ prompt: undefined });
  });

  it("still hands a running agent its prompt", () => {
    expect(reuseLaunch("claude", "fix the tests", true)).toEqual({ prompt: "fix the tests" });
  });
});
