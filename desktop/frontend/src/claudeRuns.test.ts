import { beforeEach, describe, expect, it, vi } from "vitest";

type State = { model: string; effort: string; at: number; modelAt: number; planModel?: boolean };
const mocks = vi.hoisted(() => ({ state: null as State | Error | null }));

vi.mock("../bridge/commands", () => ({
  ClaudeSessionState: async () => {
    if (mocks.state instanceof Error) throw mocks.state;
    return mocks.state;
  },
}));

import { claudeRuns, withClaudeRuns } from "./claudeRuns";
import { setAgentModelPick, useAgentModelPicks } from "./store/agentModelPicks";

const RULE = "─".repeat(40);
const said = (model: string, effort: string, at = 100_000): State => ({ model, effort, at, modelAt: at });
const runs = (terminalId?: string, screen?: string) => claudeRuns("app", "s1", terminalId, screen);

beforeEach(() => {
  mocks.state = null;
  useAgentModelPicks.setState({ byTerminal: {}, effortAt: {}, modelAt: {} });
});

describe("claudeRuns", () => {
  it("is what the session said of itself", async () => {
    mocks.state = said("claude-sonnet-5-6", "low");
    expect(await runs()).toEqual({ model: "sonnet", level: "low", ultracode: undefined });
  });

  it("takes a level switched since over an older record", async () => {
    mocks.state = said("claude-opus-5-6", "high");
    setAgentModelPick("t1", { model: "opus", effort: "low" }, 200_000);
    expect((await runs("t1")).level).toBe("low");
    setAgentModelPick("t1", { model: "opus", effort: "medium" }, 101_000);
    expect((await runs("t1")).level).toBe("high");
  });

  it("knows Ultracode by its label or by the switch, and the level under it", async () => {
    mocks.state = said("claude-opus-5-6", "xhigh");
    expect((await runs("t1")).ultracode).toBe(false);
    const labelled = [`${RULE} ultracode ─`, "❯ ", RULE].join("\n");
    expect(await runs("t1", labelled)).toEqual({ model: "opus", level: "xhigh", ultracode: true });
    setAgentModelPick("t1", { model: "opus", effort: "ultracode" }, 200_000);
    expect(await runs("t1")).toEqual({ model: "opus", level: "xhigh", ultracode: true });
  });

  it("names no model for one that plans on Opus and works on Sonnet", async () => {
    mocks.state = { ...said("claude-sonnet-5-6", "high"), planModel: true };
    expect((await runs()).model).toBe("");
    mocks.state = said("opusplan", "high");
    expect((await runs()).model).toBe("");
  });

  it("gives no level for Auto, which is none", async () => {
    mocks.state = said("claude-opus-5-6", "auto");
    expect((await runs()).level).toBe("");
  });

  it("knows nothing of a session that can't be read", async () => {
    mocks.state = new Error("no such project");
    expect(await runs()).toEqual({ model: "", level: "", ultracode: undefined });
  });
});

describe("withClaudeRuns", () => {
  const resume = "claude --resume s1";

  it("puts what the session ran in place of what the tab was opened with", () => {
    expect(withClaudeRuns(`${resume} --model opus --effort high`, { model: "sonnet", level: "low" })).toBe(
      "claude --model sonnet --effort low --resume s1",
    );
  });

  it("changes nothing it doesn't know", () => {
    const cmd = `${resume} --model opus --effort high`;
    expect(withClaudeRuns(cmd, { model: "", level: "" })).toBe(cmd);
  });

  it("keeps a model the command names more closely", () => {
    for (const asked of ["claude-opus-5-5", "'opus[1m]'", "opusplan"]) {
      const cmd = `claude --effort high --model ${asked} --resume s1`;
      expect(withClaudeRuns(cmd, { model: "opus", level: "" })).toBe(cmd);
    }
    expect(withClaudeRuns(`${resume} --model=claude-opus-5-5`, { model: "sonnet", level: "" })).toBe(
      "claude --model sonnet --resume s1",
    );
  });

  it("brings Ultracode back beside its level, and leaves it off once it was turned off", () => {
    const on = withClaudeRuns(`${resume} --effort high`, { model: "", level: "low", ultracode: true });
    expect(on).toBe(`claude --effort low --settings '{"ultracode":true}' --resume s1`);
    expect(withClaudeRuns(on, { model: "", level: "low", ultracode: true })).toBe(on);
    expect(withClaudeRuns(on, { model: "", level: "low", ultracode: false })).toBe("claude --effort low --resume s1");
    expect(withClaudeRuns(on, { model: "", level: "", ultracode: undefined })).toBe(on);
  });

  it("leaves other commands alone", () => {
    expect(withClaudeRuns("npm run dev", { model: "opus", level: "low", ultracode: true })).toBe("npm run dev");
    expect(withClaudeRuns("claude resume s1", { model: "opus", level: "low" })).toBe("claude resume s1");
  });
});
