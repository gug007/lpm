// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentUsageStats, UsageMachine } from "../types";
import { day, tokens } from "./stats/statsFixtures";

const mocks = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(async (_: unknown) => {}) }));
vi.mock("../../bridge/commands", () => ({
  AgentUsageMachines: mocks.read,
  SaveSettings: mocks.save,
  LoadSettings: async () => ({}),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../store/app", () => ({
  useAppStore: Object.assign((select: (s: unknown) => unknown) => select({ projects: [] }), {
    getState: () => ({ projects: [] }),
  }),
}));

import { settingsFromFile, useSettingsStore } from "../store/settings";
import { StatsView } from "./StatsView";

const machine = (id: string, connected = true): UsageMachine => ({
  id,
  name: id,
  platform: "macos",
  local: id === "local",
  connected,
});

function usage(): AgentUsageStats {
  const today = new Date();
  const daily = Array.from({ length: 30 }, (_, i) => {
    const at = new Date(today);
    at.setDate(today.getDate() - 29 + i);
    const date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    return day(date, [{ project: "api", total: 1000 }]);
  });
  return {
    totals: tokens(30_000),
    sessions: 30,
    daily,
    providers: [],
    models: [],
    projects: [],
    recentSessions: [],
    sources: [],
  } as unknown as AgentUsageStats;
}

let host: HTMLDivElement;
let root: Root;

const pressed = (group: string) =>
  host.querySelector(`[role="group"][aria-label="${group}"] [aria-pressed="true"]`)?.textContent;
const press = async (group: string, label: string) => {
  const button = [...host.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${group}"] button`)].find(
    (b) => b.textContent === label,
  )!;
  await act(async () => button.click());
};
const reads = () => mocks.read.mock.calls.map(([days, id]) => [days, id]);

async function open() {
  root = createRoot(host);
  await act(async () => root.render(<StatsView />));
}
/** Leaves the page and starts the app again with what was saved. */
async function reopen() {
  act(() => root.unmount());
  const saved = JSON.parse(JSON.stringify(useSettingsStore.getState()));
  useSettingsStore.setState({ statsChoice: settingsFromFile(saved).statsChoice });
  mocks.read.mockClear();
  await open();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  useSettingsStore.setState({ statsChoice: undefined });
  mocks.read.mockImplementation(async (_days: number, id: string) => ({
    machine: id,
    stats: usage(),
    machines: [machine("local"), machine("studio")],
  }));
  host = document.body.appendChild(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("what Stats opens on", () => {
  it("is the last 30 days of every computer, as bars of volume, on a fresh install", async () => {
    await open();
    expect(reads()).toEqual([[30, "all"]]);
    expect([pressed("Period"), pressed("Chart view"), pressed("Show as")]).toEqual(["30 days", "Bars", "Volume"]);
  });

  it("is the period, computer and chart picked last, without the day or project focused then", async () => {
    await open();
    await press("Show as", "Share");
    await press("Chart view", "Calendar");
    await press("Period", "All time");
    expect(useSettingsStore.getState().statsChoice).toEqual({ mode: "share", view: "calendar", days: 0 });
    await reopen();
    expect(reads()).toEqual([[0, "all"]]);
    expect([pressed("Period"), pressed("Chart view")]).toEqual(["All time", "Calendar"]);
    expect(host.querySelector('[aria-label="Show every project"]')).toBeNull();
  });

  it("groups the chart as picked last, until the period's usual grouping is picked again", async () => {
    await open();
    await press("Group by", "Week");
    await reopen();
    expect(pressed("Group by")).toBe("Week");
    await press("Group by", "Day");
    expect(JSON.parse(JSON.stringify(useSettingsStore.getState().statsChoice))).toEqual({});
    await reopen();
    expect(pressed("Group by")).toBe("Day");
  });

  it("is every computer when the one picked last can't be reached", async () => {
    useSettingsStore.setState({ statsChoice: { machine: "studio" } });
    mocks.read.mockImplementation(async (_days: number, id: string) => {
      if (id === "studio") throw new Error("studio isn't connected");
      return { machine: id, stats: usage(), machines: [machine("local"), machine("studio", false)] };
    });
    await open();
    expect(reads()).toEqual([
      [30, "studio"],
      [30, "all"],
    ]);
    expect(host.textContent).not.toContain("Could not load");
    expect(useSettingsStore.getState().statsChoice).toEqual({ machine: "studio" });
  });

  it("ignores a saved choice it doesn't know", () => {
    expect(settingsFromFile({ statsChoice: { days: 12, view: "pie", grain: "hour", mode: 3 } }).statsChoice).toBeUndefined();
  });
});

describe("hiding a tool", () => {
  const toggle = (name: string) =>
    [...host.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((b) => b.textContent === name)!;
  const click = (button: HTMLElement) => act(async () => button.click());

  beforeEach(() => {
    mocks.read.mockImplementation(async (_days: number, id: string) => {
      const stats = usage();
      stats.daily = stats.daily.map(({ date }) =>
        day(date, [
          { project: "api", total: 1000 },
          { project: "web", total: 500, provider: "codex" },
        ]),
      );
      stats.totals = tokens(45_000);
      return { machine: id, stats, machines: [machine("local")] };
    });
  });

  it("counts for the whole page, and a chip or Escape brings it back", async () => {
    await open();
    expect(host.textContent).toContain("45K");
    await click(toggle("Codex"));
    expect(host.textContent).not.toContain("45K");
    expect(host.textContent).toContain("30K");

    await click(toggle("Claude Code"));
    expect(toggle("Claude Code").getAttribute("aria-pressed")).toBe("true");

    await click(host.querySelector<HTMLElement>('[aria-label="Show both tools"]')!);
    expect(toggle("Codex").getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("45K");

    await click(toggle("Claude Code"));
    expect(host.textContent).toContain("15K");
    await act(async () => {
      toggle("Codex").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(host.querySelector('[aria-label="Show both tools"]')).toBeNull();
    expect(host.textContent).toContain("45K");
  });
});
