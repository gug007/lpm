import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));

import { accountLabel, cardTitle, skipChip, skipSentence } from "./claudePoolText";
import { useAccountsStore } from "./store/accounts";
import type { ClaudePool } from "./store/claudePool";

const NOW = 1_800_000_000_000;

beforeEach(() => {
  useAccountsStore.setState({ accounts: [{ id: "work", label: "Work" }] });
});

describe("claudePoolText", () => {
  it("titles the main login's card by the tool only while it is alone and unnamed", () => {
    const work = [{ id: "work", label: "Work" }];
    expect(cardTitle("Claude", "default", undefined, [])).toBe("Claude");
    expect(cardTitle("Claude", "default", "", work)).toBe("Main login");
    expect(cardTitle("Claude", "default", "Personal", [])).toBe("Personal");
    expect(cardTitle("Codex", "work", "Personal", work)).toBe("Work");
  });

  it("names the main login, registered accounts and removed ones", () => {
    expect(accountLabel("default")).toBe("Main login");
    expect(accountLabel("default", { mainLabel: "" } as ClaudePool)).toBe("Main login");
    expect(accountLabel("default", { mainLabel: "Personal" } as ClaudePool)).toBe("Personal");
    expect(accountLabel("work")).toBe("Work");
    expect(accountLabel("gone")).toBe("Removed account");
  });

  it("says why an account near its limit was passed over", () => {
    const resetsAt = NOW / 1000 + 2 * 3600;
    expect(skipSentence("work", { kind: "near", window: "fiveHour", percent: 91.4, resetsAt }, null, NOW)).toBe(
      "Work is at 91% of its 5-hour limit, resets in 2h",
    );
    expect(skipSentence("default", { kind: "hit", window: "weekly", resetsAt }, null, NOW)).toBe(
      "Main login hit its weekly limit, resets in 2h",
    );
    expect(skipSentence("work", { kind: "sameAccount", as: "default" })).toBe(
      "Work is signed in as the same Claude account as Main login",
    );
  });

  it("gives each reason a short chip", () => {
    expect(skipChip({ kind: "onHold" }).tone).toBe("red");
    expect(skipChip({ kind: "near", window: "weekly", percent: 95, resetsAt: 0 }, NOW)).toEqual({
      text: "95% used",
      tone: "amber",
    });
  });
});
