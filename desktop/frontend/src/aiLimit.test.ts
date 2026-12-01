import { describe, expect, it } from "vitest";
import { agentLabel, aiLimitStop, autoRetry, otherClaudeModel, retryNoteReason } from "./aiLimit";
import { AILimitError, liftAILimit } from "./aiLimitError";
import type { LimitStop } from "./claudeLimitStop";
import { aiRunPick, type AIPicker } from "./hooks/useAIPicker";

const offered: LimitStop = {
  kind: "limit",
  account: "default",
  accountLabel: "Main login",
  window: "fiveHour",
  resetsAt: 0,
  offer: { account: "work", label: "Work", fiveHour: 18, weekly: 41, near: false },
};
const allOut: LimitStop = {
  kind: "limit",
  account: "default",
  accountLabel: "Main login",
  window: "weekly",
  resetsAt: 0,
  firstFree: { account: "work", label: "Work", resetsAt: 0 },
};

describe("a run that stopped at a Claude limit", () => {
  it("rejects with the stop and its sentence", () => {
    const err = liftAILimit(`ai-limit:${JSON.stringify({ message: "Main login hit its 5-hour limit. Work has room.", stop: offered })}`);
    expect(err).toBeInstanceOf(AILimitError);
    expect(String(err)).toBe("Main login hit its 5-hour limit. Work has room.");
    expect(`${err}`).toBe("Main login hit its 5-hour limit. Work has room.");
    expect(aiLimitStop(err)?.offer?.account).toBe("work");
  });

  it("leaves any other error as it came", () => {
    expect(liftAILimit("claude failed")).toBe("claude failed");
    expect(liftAILimit("ai-limit:not json")).toBe("ai-limit:not json");
    expect(aiLimitStop("claude failed")).toBeNull();
  });
});

describe("trying again without asking", () => {
  const installed = { claude: true, codex: true };

  it("switches to the account with room only when the settings say so", () => {
    expect(autoRetry(offered, "switch", undefined, installed, agentLabel)).toEqual({ account: "work", by: "Work" });
    expect(autoRetry(offered, undefined, "codex", installed, agentLabel)).toBeNull();
  });

  it("uses the fallback agent once every account is out, when it's installed", () => {
    expect(autoRetry(allOut, undefined, "codex", installed, agentLabel)).toEqual({ cli: "codex", model: "", by: "Codex" });
    expect(autoRetry(allOut, undefined, "gemini", installed, agentLabel)).toBeNull();
    expect(autoRetry(allOut, undefined, undefined, installed, agentLabel)).toBeNull();
  });

  it("leaves a model limit to the user", () => {
    const model: LimitStop = { kind: "model", account: "default", accountLabel: "Main login", model: "Opus", resetsAt: 0 };
    expect(autoRetry(model, "switch", "codex", installed, agentLabel)).toBeNull();
    expect(otherClaudeModel("Opus")).toEqual({ value: "sonnet", label: "Sonnet" });
    expect(otherClaudeModel("Sonnet")).toEqual({ value: "opus", label: "Opus" });
  });

  it("says when the account that ran out is back", () => {
    const now = 1_000_000_000_000;
    const stop = { ...offered, resetsAt: now / 1000 + 72 * 60 };
    expect(retryNoteReason({ by: "Work", onAccount: true, stop }, now)).toBe("Main login is back in 1h 12m");
    expect(retryNoteReason({ by: "Work", onAccount: true, stop: offered }, now)).toBe("Main login hit its 5-hour limit");
  });
});

describe("what one run uses", () => {
  const ai = {
    selectedCLI: "claude",
    selectedModel: "opus",
    selectedEffort: "high",
    selectedFast: false,
    selectedAccount: "personal",
  } as AIPicker;

  it("is the picker's choice, on its account", () => {
    expect(aiRunPick(ai)).toMatchObject({ cli: "claude", model: "opus", account: "personal" });
  });

  it("takes a retry's account, model or agent in its place", () => {
    expect(aiRunPick(ai, { account: "work", by: "Work" })).toMatchObject({ cli: "claude", model: "opus", account: "work" });
    expect(aiRunPick(ai, { model: "sonnet", by: "Claude Sonnet" })).toMatchObject({ cli: "claude", model: "sonnet" });
    expect(aiRunPick(ai, { cli: "codex", model: "", by: "Codex" })).toEqual({
      cli: "codex",
      model: "",
      effort: "",
      fast: false,
      account: null,
    });
  });
});
