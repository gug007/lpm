import { describe, expect, it } from "vitest";
import type { AgentLimitsMap } from "./hooks/useAgentLimits";
import { accountUsage } from "./sidebarUsage";
import { sharedLogins } from "./store/accounts";

const NOW = 1_800_000_000_000;
const at = (hours: number) => NOW / 1000 + hours * 3600;
const limits = {
  "claude:work": {
    provider: "claude",
    accountId: "work",
    fiveHour: { usedPercent: 41, resetsAt: at(3) },
    weekly: { usedPercent: 96, resetsAt: at(48) },
    updatedAt: NOW,
  },
} as unknown as AgentLimitsMap;

describe("accountUsage", () => {
  it("leads with the week, over a lane for the 5-hour window", () => {
    expect(accountUsage(limits, "work", NOW, "weekly", "claude")).toMatchObject({
      percentText: "96%",
      detail: "2d",
      lane: { fraction: 0.41 },
      summary: "weekly 96% used · 5-hour 41% used",
      stale: false,
    });
  });

  it("leads with the window chosen for the sidebar", () => {
    expect(accountUsage(limits, "work", NOW, "fiveHour", "claude")?.percentText).toBe("41%");
  });

  it("leads with a used-up window, or keeps the chosen one beside words about it", () => {
    const out = {
      "claude:work": { ...limits["claude:work"], fiveHour: { usedPercent: 100, resetsAt: at(1.75) } },
    } as unknown as AgentLimitsMap;
    expect(accountUsage(out, "work", NOW, "weekly", "claude")).toMatchObject({ windowShort: "5h", reached: true });
    expect(accountUsage(out, "work", NOW, "weekly", "claude", { asChosen: true })).toMatchObject({
      windowShort: "",
      percentText: "96%",
      reached: false,
      limit: { text: "5-hour limit hit, resets in 1h 45m", tone: "red" },
    });
  });

  it("is nothing for an account without a reading", () => {
    expect(accountUsage(limits, "side", NOW, "weekly", "claude")).toBeNull();
  });
});

describe("sharedLogins", () => {
  it("groups the accounts on one login, in list order", () => {
    const on = (sameAs?: string) => ({ signedIn: true, email: "", ...(sameAs && { sameAs }) });
    expect(
      sharedLogins(["default", "a", "b", "c"], { default: on(), a: on("default"), b: on(), c: on("default") }),
    ).toEqual([["default", "a", "c"]]);
    expect(sharedLogins(["default", "a"], { default: on(), a: on() })).toEqual([]);
  });
});
