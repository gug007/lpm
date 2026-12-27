import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), held: vi.fn(), payload: vi.fn(), ended: {} as Record<string, unknown> }));
vi.mock("./store/terminalTargets", () => ({ sendToTerminal: mocks.send }));
vi.mock("./conversation/heldFromAgent", () => ({ heldFromTab: mocks.held }));
vi.mock("./composerPayload", () => ({ buildTerminalPayload: mocks.payload }));
vi.mock("./store/endedTerminals", () => ({ useEndedTerminals: { getState: () => ({ ended: mocks.ended }) } }));

import type { SendTargetRow } from "./sendTargets";
import { deliverToTab, missedTabsText, sentToTabsText } from "./sendToTabs";

const row = (label: string, projectLabel = "web"): SendTargetRow => ({
  projectName: "web",
  projectLabel,
  terminalId: `t-${label}`,
  label,
  emoji: "",
  historyKey: `hk-${label}`,
  offHost: false,
});

beforeEach(() => {
  mocks.payload.mockReset().mockImplementation(async (_id, text) => text);
  mocks.send.mockReset().mockReturnValue(true);
  mocks.held.mockReset().mockReturnValue(false);
  mocks.ended = {};
});

describe("deliverToTab", () => {
  it("builds the images for the tab it goes to", async () => {
    const images = { 1: "/a.png" };
    expect(await deliverToTab(row("Claude"), "look [Image #1]", images)).toEqual({ row: row("Claude"), ok: true });
    expect(mocks.payload).toHaveBeenCalledWith("t-Claude", "look [Image #1]", images);
  });

  it("says why a tab didn't take it", async () => {
    mocks.send.mockReturnValue(false);
    expect(await deliverToTab(row("Claude"), "hi", {})).toMatchObject({ ok: false, why: "Claude isn't accepting input right now." });
    mocks.ended = { "t-Claude": {} };
    expect(await deliverToTab(row("Claude"), "hi", {})).toMatchObject({ ok: false, why: "Claude has ended. Restart it or close its tab." });
    mocks.payload.mockRejectedValue("no network");
    expect(await deliverToTab(row("Claude"), "hi", {})).toMatchObject({ ok: false, why: "Couldn't reach Claude: no network" });
  });

  it("leaves a tab held back by its own notice to that notice", async () => {
    mocks.held.mockReturnValue(true);
    expect(await deliverToTab(row("Claude"), "hi", {})).toMatchObject({ ok: false, why: "" });
    expect(mocks.send).not.toHaveBeenCalled();
  });
});

it("says how many tabs got it and names those that didn't", () => {
  expect(sentToTabsText(3)).toBe("Sent to 3 tabs");
  const missed = (label: string) => ({ row: row(label), ok: false as const, why: "" });
  expect(missedTabsText([{ row: row("Claude"), ok: true }, missed("Codex")])).toEqual({
    title: "Codex in web couldn't take the prompt",
    description: "It went to 1 tab. It's still in the box to try again.",
  });
  expect(missedTabsText([missed("Codex"), missed("Claude 2")])).toEqual({
    title: "Codex in web and Claude 2 in web couldn't take the prompt",
    description: "It's still in the box to try again.",
  });
});
