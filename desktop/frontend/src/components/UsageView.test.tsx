// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const named: Record<string, (...args: unknown[]) => unknown> = {};
  return { named, app: { selected: null as string | null, projects: [] as unknown[] } };
});

vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select(mocks.app),
}));
vi.mock(
  "../../bridge/commands",
  () =>
    new Proxy(
      {},
      {
        has: () => true,
        get: (_t, prop: string) => {
          if (prop === "then") return undefined;
          if (!mocks.named[prop]) mocks.named[prop] = vi.fn(async () => null);
          return mocks.named[prop];
        },
      },
    ),
);
vi.mock("../../bridge/runtime", () => ({
  EventsOn: vi.fn(() => () => {}),
}));

import { useAccountsStore } from "../store/accounts";
import { useMachineClaudeStore } from "../store/machineClaude";
import { useSettingsStore } from "../store/settings";
import { UsageView } from "./UsageView";

const SLUG = "abcdef12";
const SERVER_PROJECT = `peer-${SLUG}-api`;
const IN_A_DAY = Math.floor(Date.now() / 1000) + 25 * 3600;

function weekly(usedPercent: number, updatedAt = Date.now()) {
  return {
    "claude:default": {
      provider: "claude",
      accountId: "default",
      weekly: { usedPercent, resetsAt: IN_A_DAY },
      updatedAt,
      noFiveHour: true,
    },
  };
}

let container: HTMLDivElement;
let root: Root;

function fn(name: string) {
  mocks.named[name] = mocks.named[name] ?? vi.fn();
  return mocks.named[name] as ReturnType<typeof vi.fn>;
}

async function render() {
  await act(async () => {
    root.render(<UsageView onClose={() => {}} />);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function weeklyPercent(): string | null {
  const match = container.textContent?.match(/Weekly\s*(?:Even pace: \d+%)?\s*(\d+)\s*%/i);
  return match ? match[1] : null;
}

beforeEach(() => {
  for (const key of Object.keys(mocks.named)) delete mocks.named[key];
  fn("AgentLimits").mockResolvedValue(weekly(16));
  fn("PeerInvoke").mockImplementation(async (slug: string, cmd: string) => {
    if (slug !== SLUG) throw new Error(`no machine ${slug}`);
    if (cmd === "agent_limits") return weekly(73);
    if (cmd === "host_claude_accounts") return { accounts: [], statuses: [], usage: {}, pool: null };
    return null;
  });
  fn("PeerSettingsGet").mockResolvedValue({ claudeLimitsEnabled: true });
  fn("LimitReminders").mockResolvedValue([]);
  fn("AgentUsageMachines").mockResolvedValue(null);
  fn("PeerState").mockResolvedValue({ host: {}, peers: [] });
  useSettingsStore.setState({ claudeLimitsEnabled: true });
  useAccountsStore.setState({ accounts: [], statuses: {}, usage: {} });
  useMachineClaudeStore.setState({ machines: {}, aliases: { [SLUG]: "TauCloud" } });
  mocks.app.selected = null;
  mocks.app.projects = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("UsageView", () => {
  it("shows this Mac's usage for a project on it", async () => {
    mocks.app.selected = "web";
    await render();

    expect(weeklyPercent()).toBe("16");
    expect(container.textContent).toContain("Live plan usage on this Mac");
  });

  // The sidebar meter reads the selected project's machine, and clicking it
  // opens this window: both must show the same login's numbers.
  it("opens on the paired machine the selected project is on", async () => {
    mocks.app.selected = SERVER_PROJECT;
    await render();

    expect(fn("PeerInvoke")).toHaveBeenCalledWith(SLUG, "agent_limits", {});
    expect(weeklyPercent()).toBe("73");
    expect(container.textContent).toContain("Live plan usage on TauCloud");
  });

  it("switches to this Mac from the computer menu", async () => {
    mocks.app.selected = SERVER_PROJECT;
    await render();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Usage on TauCloud"]')!.click();
    });
    const thisMac = [...document.body.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "This Mac" && !b.getAttribute("aria-label"),
    )!;
    await act(async () => thisMac.click());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(weeklyPercent()).toBe("16");
    expect(container.textContent).toContain("Live plan usage on this Mac");
  });

  it("keeps the usual title with no other computer", async () => {
    useMachineClaudeStore.setState({ aliases: {} });
    mocks.app.selected = SERVER_PROJECT;
    await render();

    expect(weeklyPercent()).toBe("16");
    expect(container.textContent).toContain("Live plan usage for your AI coding tools");
    expect(container.querySelector('button[aria-label^="Usage on"]')).toBeNull();
  });

  it("turns Claude usage on for a paired machine there", async () => {
    fn("PeerSettingsGet").mockResolvedValue({ claudeLimitsEnabled: false });
    fn("PeerSettingsSet").mockResolvedValue({ claudeLimitsEnabled: true });
    fn("PeerInvoke").mockImplementation(async (_slug: string, cmd: string) =>
      cmd === "agent_limits" ? {} : { accounts: [], statuses: [], usage: {}, pool: null },
    );
    mocks.app.selected = SERVER_PROJECT;
    await render();

    const enable = [...container.querySelectorAll("button")].find((b) => b.textContent === "Enable")!;
    await act(async () => enable.click());

    expect(fn("PeerSettingsSet")).toHaveBeenCalledWith(SLUG, { claudeLimitsEnabled: true });
    expect(fn("ApplyClaudeLimits")).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Turn off Claude usage");
  });

  it("reads a paired machine's account there", async () => {
    const twoHoursAgo = Date.now() - 2 * 3600 * 1000;
    fn("PeerInvoke").mockImplementation(async (_slug: string, cmd: string) =>
      cmd === "agent_limits" ? weekly(73, twoHoursAgo) : { accounts: [], statuses: [], usage: {}, pool: null },
    );
    mocks.app.selected = SERVER_PROJECT;
    await render();

    const read = [...container.querySelectorAll("button")].find((b) => /Read it now/i.test(b.textContent ?? ""))!;
    await act(async () => read.click());

    expect(fn("PeerInvoke")).toHaveBeenCalledWith(SLUG, "claude_read_usage", { account: "default" });
    expect(fn("ClaudeReadUsage")).not.toHaveBeenCalled();
  });
});
