// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {}, BrowserOpenURL: () => {} }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ projects: [], triggerRemoteAction: vi.fn() }) } }));
vi.mock("./store/settings", () => ({ getSettings: () => ({}), saveSettings: vi.fn() }));

import { fixLaunch, unattendedTabs } from "./ciFix";
import { launchpadTabs, type LaunchpadOption } from "./launchpadAgentActions";
import { loadShipPick, saveShipPick, shipBlocks, type ShipOptions } from "./shipOptions";
import type { ActionInfo } from "./types";

const options: ShipOptions = { base: "main", methods: ["squash"] };
const action = (over: Partial<ActionInfo>) =>
  ({ name: "claude", label: "Claude", cmd: "claude", type: "terminal", ...over }) as ActionInfo;
const claude: LaunchpadOption = { id: "claude", label: "Claude", agent: "claude", action: action({}) };

beforeEach(() => localStorage.clear());

describe("the ship window's choices", () => {
  it("are off until picked, then stay as left", () => {
    expect(loadShipPick()).toEqual({ fix: false, merge: false });
    saveShipPick({ fix: true, merge: false });
    expect(loadShipPick()).toEqual({ fix: true, merge: false });
    localStorage.setItem("lpm:board:ship:v1", "{broken");
    expect(loadShipPick()).toEqual({ fix: false, merge: false });
  });

  it("say why one can't be used", () => {
    expect(shipBlocks({ kind: "loaded", options }, claude)).toEqual({ fix: null, merge: null });
    expect(shipBlocks({ kind: "loaded", options }, null).fix).toContain("No agent");
    expect(shipBlocks({ kind: "loaded", options: { ...options, noMerge: "Needs a review." } }, claude)).toEqual({
      fix: null,
      merge: "Needs a review.",
    });
    expect(shipBlocks({ kind: "failed", reason: "offline" }, claude)).toEqual({ fix: "offline", merge: "offline" });
  });
});

describe("unattendedTabs", () => {
  it("keeps the agents that start with nobody there to answer", () => {
    const tabs = launchpadTabs(
      [
        action({}),
        action({ name: "asks", inputs: [{ key: "ticket" }] as ActionInfo["inputs"] }),
        action({ name: "confirms", confirm: true }),
      ],
      "api",
    );
    expect(unattendedTabs(tabs, {}).map((t) => t.key)).toEqual(["claude"]);
  });

  it("leaves out a bare agent the machine doesn't have", () => {
    const bare = unattendedTabs(launchpadTabs([], "api"), { claude: true, codex: false });
    expect(bare.map((t) => t.key)).toContain("claude");
    expect(bare.map((t) => t.key)).not.toContain("codex");
  });
});

describe("fixLaunch", () => {
  it("names the project's button, or the agent it has none for", () => {
    expect(fixLaunch(claude)).toEqual({ action: "claude" });
    expect(fixLaunch({ id: "codex", label: "Codex", agent: "codex" })).toMatchObject({ agent: { agent: "codex" } });
  });
});
