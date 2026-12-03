import { describe, expect, it } from "vitest";
import type { LimitStop } from "./claudeLimitStop";
import type { AgentLimitsMap } from "./hooks/useAgentLimits";
import { isPlanLimitText, limitSwitchOffer } from "./limitSwitchOffer";

const NOW = 1_800_000_000_000;
const LATER = NOW / 1000 + 3600;

function reading(id: string, fiveHour: number, weekly: number, resetsAt = LATER): AgentLimitsMap {
  return {
    [`claude:${id}`]: {
      provider: "claude",
      accountId: id,
      fiveHour: { usedPercent: fiveHour, resetsAt },
      weekly: { usedPercent: weekly, resetsAt },
      updatedAt: NOW,
    },
  };
}

const names: Record<string, string> = { default: "Main login", a: "Claude 2", b: "Work" };

function offer(limits: AgentLimitsMap, extra: Partial<Parameters<typeof limitSwitchOffer>[0]> = {}) {
  return limitSwitchOffer({
    stop: null,
    ids: ["default", "a", "b"],
    current: "default",
    signedIn: () => true,
    label: (id) => names[id],
    limits,
    now: NOW,
    ...extra,
  });
}

describe("isPlanLimitText", () => {
  it("reads Claude Code's plan limit lines", () => {
    expect(isPlanLimitText("You've hit your weekly limit · resets 5am (Asia/Yerevan)")).toBe(true);
    expect(isPlanLimitText("You've hit your session limit · resets 3pm")).toBe(true);
    expect(isPlanLimitText("Claude AI usage limit reached|1712345678")).toBe(true);
    expect(isPlanLimitText("5-hour limit reached ∙ resets 3am")).toBe(true);
    expect(isPlanLimitText("Opus limit reached ∙ resets Oct 9")).toBe(true);
  });

  it("leaves other failures alone", () => {
    expect(isPlanLimitText("API Error: 529 Overloaded")).toBe(false);
    expect(isPlanLimitText("API Error: Rate limit reached")).toBe(false);
    expect(isPlanLimitText("Credit balance is too low")).toBe(false);
  });
});

describe("limitSwitchOffer", () => {
  it("offers the account with the most room, never the one the tab runs on", () => {
    const limits = { ...reading("default", 100, 100), ...reading("a", 3, 45), ...reading("b", 10, 20) };
    expect(offer(limits)).toEqual({ account: "b", label: "Work" });
  });

  it("passes over accounts at a limit or signed out, and reads unread ones last", () => {
    const limits = { ...reading("default", 100, 100), ...reading("a", 20, 100) };
    expect(offer(limits)).toEqual({ account: "b", label: "Work" });
    expect(offer(limits, { signedIn: (id) => id !== "b" })).toBeNull();
    expect(offer({ ...limits, ...reading("b", 90, 99) })).toEqual({ account: "b", label: "Work" });
  });

  it("waits to know which account the tab runs on", () => {
    expect(offer(reading("a", 3, 45), { current: undefined })).toBeNull();
  });

  it("forgets readings whose window has reset", () => {
    const limits = { ...reading("a", 100, 100, NOW / 1000 - 60), ...reading("b", 50, 50) };
    expect(offer(limits)).toEqual({ account: "b", label: "Work" });
  });

  it("takes the Mac's pick while switching is on, and none where it offers none", () => {
    const limits = { ...reading("a", 3, 45), ...reading("b", 10, 20) };
    const stop: LimitStop = {
      kind: "limit",
      account: "default",
      accountLabel: "Main login",
      window: "weekly",
      resetsAt: LATER,
      offer: { account: "a", label: "Claude 2", near: false },
    };
    expect(offer(limits, { stop })).toEqual({ account: "a", label: "Claude 2" });
    expect(offer(limits, { stop: { ...stop, offer: undefined } })).toBeNull();
    expect(offer(limits, { stop: { ...stop, kind: "hold", offer: undefined } })).toBeNull();
  });
});
