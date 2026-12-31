// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listAllJobs: vi.fn(),
  browserOpenURL: vi.fn(),
  keepAwakeState: vi.fn(),
  keepAwakeSet: vi.fn(),
  keepAwakeSetPrefs: vi.fn(),
  keepAwakeLid: vi.fn(),
  peerInvoke: vi.fn(),
  githubStarred: vi.fn(),
  githubSetStar: vi.fn(),
  getVersion: vi.fn(),
  checkForUpdate: vi.fn(),
  openPortsView: vi.fn(),
  remoteState: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  ListAllJobs: mocks.listAllJobs,
  GetProject: vi.fn(),
  ListPortsOverview: vi.fn(),
  KeepAwakeState: mocks.keepAwakeState,
  KeepAwakeSet: mocks.keepAwakeSet,
  KeepAwakeSetPrefs: mocks.keepAwakeSetPrefs,
  KeepAwakeLid: mocks.keepAwakeLid,
  GithubStarred: mocks.githubStarred,
  GithubSetStar: mocks.githubSetStar,
  PeerInvoke: mocks.peerInvoke,
  GetVersion: mocks.getVersion,
  CheckForUpdate: mocks.checkForUpdate,
  RemoteState: mocks.remoteState,
  DiskLow: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: vi.fn(() => () => {}),
  BrowserOpenURL: mocks.browserOpenURL,
}));
vi.mock("../store/app", () => ({
  useAppStore: Object.assign(
    (pick: (s: { view: string; projects: never[] }) => unknown) => pick({ view: "projects", projects: [] }),
    { getState: () => ({ projects: [] }) },
  ),
}));
vi.mock("./ports/portsActions", () => ({ openPortsView: mocks.openPortsView }));
vi.mock("../store/projectArchive", () => ({
  openArchiveView: vi.fn(),
  useArchivedCount: () => 0,
}));

import { EventsOn } from "../../bridge/runtime";
import { useCollapsedAgents } from "../sidebarCollapsed";
import { useReleaseVersions } from "../store/releaseVersions";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import type { Settings } from "../store/settings";
import { useSettingsStore } from "../store/settings";
import { useTerminalTitles } from "../store/terminalTitles";
import { STATUS_ERROR, STATUS_RUNNING, STATUS_WAITING, type StatusEntry } from "../types";
import { SidebarFooterNav } from "./SidebarFooterNav";

function entry(value: string, paneID?: string): StatusEntry {
  return { key: `claude_code_${paneID ?? "loose"}`, value, priority: 0, timestamp: Date.now(), paneID };
}

let container: HTMLDivElement;
let root: Root;

const noop = () => {};

function renderNav(overrides: Partial<Parameters<typeof SidebarFooterNav>[0]> = {}) {
  act(() => {
    root.render(
      <SidebarFooterNav
        showTerminals={false}
        onTerminals={noop}
        onOpenTerminalTab={noop}
        showScheduled={false}
        onScheduled={noop}
        showUsage={false}
        onUsage={noop}
        showStats={false}
        onStats={noop}
        showMobile={false}
        onMobile={noop}
        showSettings={false}
        onSettings={noop}
        onFeedback={noop}
        onUpdate={noop}
        {...overrides}
      />,
    );
  });
}

function buttonWithText(text: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(text),
  ) as HTMLButtonElement | undefined;
}

function byLabel(label: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === label,
  ) as HTMLButtonElement | undefined;
}

const moreButton = () => byLabel("More");
const openMore = () => act(() => moreButton()!.click());
// The row's options button opens the menu that holds the move and reset actions.
const openRowMenu = (label: string) =>
  act(() => byLabel(`More options for ${label}`)!.click());
const pick = (text: string) => act(() => buttonWithText(text)!.click());
// The More menu's Tools row opens its panel on a click as well as on hover.
const openTools = () => pick("Tools");

const KEEP_AWAKE = {
  supported: true,
  screenSupported: true,
  mode: "off",
  active: false,
  agents: 0,
  endsIn: null,
  tailMinutes: 5,
  screen: false,
  battery: true,
  floor: 20,
  power: "idle",
};

beforeEach(() => {
  mocks.listAllJobs.mockResolvedValue([]);
  mocks.keepAwakeState.mockResolvedValue(KEEP_AWAKE);
  mocks.keepAwakeSet.mockResolvedValue(KEEP_AWAKE);
  mocks.keepAwakeSetPrefs.mockResolvedValue(KEEP_AWAKE);
  mocks.keepAwakeLid.mockResolvedValue({ lid: "none", onPower: true });
  mocks.peerInvoke.mockRejectedValue(new Error("no peer"));
  mocks.getVersion.mockResolvedValue("0.7.66");
  mocks.githubSetStar.mockRejectedValue(new Error("gh isn't installed"));
  mocks.remoteState.mockResolvedValue({ devices: [] });
  useGlobalAgentStatus.setState({ entries: [] });
  useTerminalTitles.setState({ byProject: {}, focusedByProject: {} });
  useCollapsedAgents.setState({ collapsed: new Set() });
  useSettingsStore.setState({
    sidebarNavInSidebar: undefined,
    githubStarred: undefined,
    // Persistence goes through the bridge; here it just has to round-trip.
    update: async (partial: Partial<Settings>) => {
      useSettingsStore.setState(partial);
    },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("SidebarFooterNav", () => {
  it("stars lpm from the Star on GitHub row through gh, then drops the row", async () => {
    mocks.githubSetStar.mockResolvedValue("octocat");
    renderNav();
    openMore();
    openTools();
    pick("Star on GitHub");
    await act(async () => {});

    expect(mocks.githubSetStar).toHaveBeenCalledWith(true);
    expect(mocks.browserOpenURL).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().githubStarred).toBe(true);
    openMore();
    openTools();
    expect(buttonWithText("Usage")).toBeDefined();
    expect(buttonWithText("Star on GitHub")).toBeUndefined();
  });

  it("opens lpm's GitHub repo from the Star on GitHub row when gh can't star it", async () => {
    renderNav();
    openMore();
    openTools();
    pick("Star on GitHub");
    await act(async () => {});

    expect(mocks.browserOpenURL).toHaveBeenCalledWith("https://github.com/gug007/lpm");
  });

  it("drops the Star on GitHub row once lpm is back in front and the star is there", async () => {
    mocks.githubStarred.mockResolvedValue(true);
    renderNav();
    openMore();
    openTools();
    pick("Star on GitHub");
    await act(async () => {});
    expect(mocks.githubStarred).not.toHaveBeenCalled();

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(mocks.githubStarred).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().githubStarred).toBe(true);
    openMore();
    openTools();
    expect(buttonWithText("Usage")).toBeDefined();
    expect(buttonWithText("Star on GitHub")).toBeUndefined();
  });

  it("opens Support & Feedback from the icon beside More, not from the menu", () => {
    const onFeedback = vi.fn();
    renderNav({ onFeedback });

    act(() => byLabel("Support & Feedback")!.click());
    expect(onFeedback).toHaveBeenCalledTimes(1);

    openMore();
    expect(buttonWithText("Support & Feedback")).toBeUndefined();
  });

  it("opens Settings from the icon before Support & Feedback, not from the menu", () => {
    const onSettings = vi.fn();
    renderNav({ onSettings });

    const settings = byLabel("Settings")!;
    const feedback = byLabel("Support & Feedback")!;
    expect(settings.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => settings.click());
    expect(onSettings).toHaveBeenCalledTimes(1);

    openMore();
    expect(buttonWithText("Settings")).toBeUndefined();
  });

  it("starts with To-dos and Terminals as the only rows outside the menu", () => {
    renderNav();

    expect(buttonWithText("To-dos")).toBeDefined();
    expect(buttonWithText("Terminals")).toBeDefined();
    expect(buttonWithText("Keep awake")).toBeUndefined();
    expect(buttonWithText("Stats")).toBeUndefined();

    openMore();
    expect(buttonWithText("Keep awake")).toBeDefined();
    expect(buttonWithText("Reset to default")).toBeUndefined();
  });

  it("moves a menu row into the sidebar and leaves it out of the menu", () => {
    const onStats = vi.fn();
    renderNav({ onStats });

    openMore();
    openTools();
    openRowMenu("Stats");
    pick("Move to the sidebar");

    expect(useSettingsStore.getState().sidebarNavInSidebar).toEqual(["todos", "terminals", "stats"]);

    // Now a sidebar row: reachable with the menu shut, and gone from it.
    act(() => moreButton()!.click());
    const stats = buttonWithText("Stats");
    expect(stats).toBeDefined();
    act(() => stats!.click());
    expect(onStats).toHaveBeenCalledOnce();

    openMore();
    expect([...container.querySelectorAll("button")].filter((b) => b.textContent?.includes("Stats"))).toHaveLength(1);
  });

  it("folds Usage, Stats, Ports, Weekly recap and Star on GitHub into Tools, above Check for updates", () => {
    const onUsage = vi.fn();
    renderNav({ onUsage });

    openMore();
    const tools = ["Usage", "Stats", "Ports", "Weekly recap", "Star on GitHub"];
    for (const label of tools) expect(buttonWithText(label)).toBeUndefined();
    const menu = moreButton()!.nextElementSibling!;
    const rows = [...menu.querySelectorAll("button")]
      .filter((b) => !b.getAttribute("aria-label"))
      .map((b) => b.textContent);
    expect(rows).toEqual(["Lessons", "Gallery", "Keep awake", "Automations", "Archive", "Disk space", "Mobile app", "Tools", "Check for updates"]);

    openTools();
    for (const label of tools) expect(buttonWithText(label)).toBeDefined();
    pick("Usage");
    expect(onUsage).toHaveBeenCalledOnce();
    expect(moreButton()!.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the Ports view from its row in Tools", () => {
    renderNav();

    openMore();
    openTools();
    pick("Ports");

    expect(mocks.openPortsView).toHaveBeenCalledOnce();
  });

  it("keeps Tools open while one of its rows has its options menu up", async () => {
    vi.useFakeTimers();
    try {
      renderNav();
      openMore();
      openTools();
      openRowMenu("Ports");
      const menuItem = buttonWithText("Move to the sidebar")!;
      act(() => {
        menuItem.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      });
      await act(async () => vi.advanceTimersByTime(300));

      expect(buttonWithText("Weekly recap")).toBeDefined();
      act(() => menuItem.click());
      expect(useSettingsStore.getState().sidebarNavInSidebar).toEqual(["todos", "terminals", "ports"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops Tools once every tool is in the sidebar, keeping Check for updates last", () => {
    useReleaseVersions.setState({ app: "0.7.66" });
    useSettingsStore.setState({
      sidebarNavInSidebar: ["todos", "terminals", "usage", "stats", "ports", "recap", "github"],
    });
    renderNav();

    openMore();

    expect(buttonWithText("Tools")).toBeUndefined();
    const menu = moreButton()!.nextElementSibling!;
    expect([...menu.querySelectorAll("button")].at(-1)!.textContent).toBe("Check for updates");
  });

  it("shows Archive with nothing archived", () => {
    renderNav();

    openMore();

    expect(buttonWithText("Archive")).toBeDefined();
  });

  it("stops offering Mobile app in the menu once a phone is paired", async () => {
    mocks.remoteState.mockResolvedValue({ devices: [{ id: "phone" }] });
    renderNav();
    await act(async () => {});

    openMore();
    expect(buttonWithText("Mobile app")).toBeUndefined();
    expect(buttonWithText("Automations")).toBeDefined();
  });

  it("offers Mobile app again when the last phone is removed", async () => {
    let devices: unknown[] = [{ id: "phone" }];
    mocks.remoteState.mockImplementation(async () => ({ devices }));
    const handlers: Record<string, () => void> = {};
    vi.mocked(EventsOn).mockImplementation((name: string, cb: () => void) => {
      handlers[name] = cb;
      return () => {};
    });
    renderNav();
    await act(async () => {});
    openMore();
    expect(buttonWithText("Mobile app")).toBeUndefined();

    devices = [];
    await act(async () => handlers["remote-devices-changed"]!());

    expect(buttonWithText("Mobile app")).toBeDefined();
  });

  it("keeps a Mobile app row the user pinned, phone or not", async () => {
    mocks.remoteState.mockResolvedValue({ devices: [{ id: "phone" }] });
    useSettingsStore.setState({ sidebarNavInSidebar: ["todos", "terminals", "mobile"] });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Mobile app")).toBeDefined();
  });

  it("moves a sidebar row back into the menu", () => {
    renderNav();

    openRowMenu("Terminals");
    pick("Move to the More menu");
    expect(useSettingsStore.getState().sidebarNavInSidebar).toEqual(["todos"]);
    expect(buttonWithText("Terminals")).toBeUndefined();

    openMore();
    expect(buttonWithText("Terminals")).toBeDefined();
  });

  it("hands a moved row's badge over to the sidebar so the More button stops signalling it", async () => {
    mocks.listAllJobs.mockResolvedValue([{ unread: 1 }, { unread: 2 }, { unread: 0 }]);
    renderNav();
    await act(async () => {});

    expect(moreButton()!.querySelector('[data-signal="new"]')).not.toBeNull();
    expect(moreButton()!.textContent).toBe("More");
    expect(moreButton()!.title).toContain("2 automations with new messages");

    openMore();
    openRowMenu("Automations");
    pick("Move to the sidebar");

    const more = moreButton()!;
    expect(more.querySelector("[data-signal]")).toBeNull();
    expect(more.title).not.toContain("new messages");
    expect(buttonWithText("Automations")!.textContent).toContain("2");
  });

  it("resets the layout from the menu", () => {
    renderNav();

    openMore();
    openTools();
    openRowMenu("Stats");
    pick("Move to the sidebar");
    openRowMenu("Usage");
    pick("Move to the sidebar");
    expect(useSettingsStore.getState().sidebarNavInSidebar).toEqual(["todos", "terminals", "usage", "stats"]);

    // The menu stays open across moves, so Reset is right there.
    pick("Reset to default");

    expect(useSettingsStore.getState().sidebarNavInSidebar).toBeUndefined();
    expect(buttonWithText("Terminals")).toBeDefined();
    expect(buttonWithText("Stats")).toBeUndefined();
  });

  it("drops the More button once every row is in the sidebar, and resets from a row", () => {
    useSettingsStore.setState({
      sidebarNavInSidebar: [
        "todos",
        "terminals",
        "lessons",
        "gallery",
        "awake",
        "automations",
        "archive",
        "disk",
        "usage",
        "stats",
        "ports",
        "recap",
        "mobile",
        "github",
      ],
    });
    renderNav();

    expect(moreButton()).toBeUndefined();

    // Right-click reaches the same menu as the row's options button.
    act(() => {
      buttonWithText("Stats")!.dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, clientX: 20, clientY: 20 }),
      );
    });
    pick("Reset to default");

    expect(useSettingsStore.getState().sidebarNavInSidebar).toBeUndefined();
    expect(moreButton()).toBeDefined();
  });
});

describe("SidebarFooterNav Keep awake in the More menu", () => {
  const cup = () =>
    [...container.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith("Keep awake:"));
  const coffee = () => cup()?.querySelector('path[stroke="none"]') != null;

  it("gives the footer its own keep-awake button while it keeps the machine awake", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: true, power: "awake" });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Keep awake")).toBeUndefined();
    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: until you turn it off");
    expect(moreButton()!.contains(cup()!)).toBe(false);
    expect(moreButton()!.title).not.toContain("awake");
    expect(coffee()).toBe(true);
    expect(cup()!.className).not.toContain("accent-amber");
  });

  it("shows only the cup while agents hold it", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 2 });
    renderNav();
    await act(async () => {});

    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: 2 agents working");
    expect(cup()!.textContent).toBe("");
    expect(coffee()).toBe(true);
  });

  it("fills the cup while a set time runs", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "timed", active: true, endsIn: 42 * 60_000 });
    renderNav();
    await act(async () => {});

    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: 42 min left");
    expect(cup()!.textContent).toBe("");
    expect(coffee()).toBe(true);
  });

  it("leaves the button to the row while the row sits in the sidebar", async () => {
    useSettingsStore.setState({ sidebarNavInSidebar: ["terminals", "awake"] });
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: true, power: "awake" });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Keep awake")).toBeDefined();
    expect(cup()).toBeUndefined();
  });

  const hover = (el: Element) =>
    act(() => {
      el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
    });
  const panelText = () => container.querySelector('[role="radiogroup"]')?.closest(".menu-pop")?.textContent;

  it("opens its menu beside its row on hover, and keeps More open", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 1 });
    renderNav();
    await act(async () => {});

    openMore();
    const row = buttonWithText("Keep awake")!;
    expect(row.textContent).toContain("1 agent");
    expect(panelText()).toBeUndefined();
    hover(row);

    expect(panelText()).toContain("1 agent working · then 5 min more");
    expect(panelText()).toContain("Awake");
    expect(moreButton()!.getAttribute("aria-expanded")).toBe("true");
    const always = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Until I turn it off"))!;
    await act(async () => always.click());
    expect(mocks.keepAwakeSet).toHaveBeenCalledWith("always", undefined);
    expect(moreButton()!.getAttribute("aria-expanded")).toBe("true");
  });

  it("opens its menu from a click on its row too", async () => {
    renderNav();
    await act(async () => {});

    openMore();
    act(() => buttonWithText("Keep awake")!.click());

    expect(panelText()).toContain("For a set time");
    expect(moreButton()!.getAttribute("aria-expanded")).toBe("true");
  });

  const cardButton = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === text && !b.closest("[data-context-menu]"));

  it("turns off from the cup's card without opening More", async () => {
    vi.useFakeTimers();
    try {
      mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 1 });
      renderNav();
      await act(async () => {});
      hover(cup()!);
      await act(async () => vi.advanceTimersByTime(200));

      expect(document.body.textContent).toContain("1 agent working.");
      await act(async () => cardButton("Turn off")!.click());
      expect(mocks.keepAwakeSet).toHaveBeenCalledWith("off", undefined);
      expect(moreButton()!.getAttribute("aria-expanded")).toBe("false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("adds an hour from the cup's card while a set time runs", async () => {
    vi.useFakeTimers();
    try {
      mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "timed", active: true, endsIn: 20 * 60_000 });
      renderNav();
      await act(async () => {});
      hover(cup()!);
      await act(async () => vi.advanceTimersByTime(200));

      await act(async () => cardButton("+1 h")!.click());
      expect(mocks.keepAwakeSet).toHaveBeenCalledWith("extend", 60);
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens the whole menu from a click on the cup, and closes More", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: true, power: "awake" });
    renderNav();
    await act(async () => {});
    openMore();

    act(() => {
      cup()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      cup()!.click();
    });
    expect(document.querySelector("[data-context-menu]")?.textContent).toContain("Until you turn it off or quit lpm");
    expect(moreButton()!.getAttribute("aria-expanded")).toBe("false");

    act(() => {
      cup()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      cup()!.click();
    });
    expect(document.querySelector("[data-context-menu]")).toBeNull();
  });

  it("has no cup while Keep awake is off", async () => {
    renderNav();
    await act(async () => {});

    expect(cup()).toBeUndefined();
  });

  it("shows an empty gray cup while it waits for the next agent", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: false });
    renderNav();
    await act(async () => {});

    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: ready for the next agent");
    expect(cup()!.className).not.toContain("border-dashed");
    expect(cup()!.textContent).toBe("");
    expect(coffee()).toBe(false);
  });

  it("turns the cup amber near the end of the time after the last agent", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, endsIn: 4 * 60_000 + 32_000 });
    renderNav();
    await act(async () => {});

    expect(cup()!.textContent).toBe("");
    expect(cup()!.className).toContain("accent-amber");
  });

  it("marks a cup that is on but can't hold", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: false, power: "battery" });
    renderNav();
    await act(async () => {});

    expect(cup()!.textContent).toBe("");
    expect(coffee()).toBe(false);
    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: on battery, so not held");
  });

  const STUDIO = { slug: "studio", alias: "Studio", host: "studio.local", port: 8766, enabled: true, connected: true };

  const studioKeptAwake = () =>
    mocks.peerInvoke.mockImplementation((_slug: string, cmd: string) =>
      cmd === "keep_awake_state"
        ? Promise.resolve({ ...KEEP_AWAKE, mode: "timed", active: true, endsIn: 30 * 60_000, power: "awake" })
        : Promise.reject(new Error("no")),
    );

  it("has no cup for a connected computer kept awake while this one is off", async () => {
    studioKeptAwake();
    renderNav({ peers: [STUDIO] as never });
    await act(async () => {});

    expect(cup()).toBeUndefined();
  });

  it("speaks for this computer only on the cup, and gives each its own tab", async () => {
    studioKeptAwake();
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: true, power: "awake" });
    renderNav({ peers: [STUDIO] as never });
    await act(async () => {});

    expect(cup()!.getAttribute("aria-label")).toBe("Keep awake: until you turn it off");
    expect(cup()!.textContent).toBe("");
    expect(coffee()).toBe(true);
    act(() => {
      cup()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      cup()!.click();
    });
    await act(async () => {});
    const menu = () => document.querySelector("[data-context-menu]")!;
    const tabs = [...menu().querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.textContent)).toEqual(["This Mac, kept awake", "Studio, kept awake"]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(menu().textContent).toContain("Keep this Mac awake");

    act(() => (tabs[1] as HTMLButtonElement).click());
    expect(menu().textContent).toContain("Keep Studio awake");
    expect(menu().textContent).not.toContain("Loading");
    expect(menu().textContent).toContain("For a set time");
  });

  it("leaves out a connected computer that can't be kept awake", async () => {
    mocks.peerInvoke.mockResolvedValue({ ...KEEP_AWAKE, supported: false, power: "unsupported" });
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "always", active: true, power: "awake" });
    renderNav({ peers: [STUDIO] as never });
    await act(async () => {});
    act(() => {
      cup()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      cup()!.click();
    });

    expect(document.querySelector('[data-context-menu] [role="tab"]')).toBeNull();
  });

  it("closes its menu once the pointer rests on another row, not when it leaves the menus", async () => {
    vi.useFakeTimers();
    try {
      renderNav();
      await act(async () => {});
      openMore();
      hover(buttonWithText("Keep awake")!);

      hover(document.body);
      await act(async () => vi.advanceTimersByTime(300));
      expect(panelText()).toBeDefined();

      hover(buttonWithText("Automations")!);
      await act(async () => vi.advanceTimersByTime(300));
      expect(panelText()).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("SidebarFooterNav Keep awake in the sidebar", () => {
  beforeEach(() => {
    useSettingsStore.setState({ sidebarNavInSidebar: ["terminals", "awake"] });
  });

  it("shows how many agents keep the machine awake", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 2 });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Keep awake")!.textContent).toContain("2 agents");
  });

  it("says the time left of a set time on the row", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "timed", active: true, endsIn: 90 * 60_000 });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Keep awake")!.textContent).toMatch(/1h (30|29)m$/);
  });

  it("opens its menu from the row and turns it on until turned off", async () => {
    renderNav();
    await act(async () => {});

    act(() => buttonWithText("Keep awake")!.click());
    const always = [...document.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Until I turn it off"),
    )!;
    expect(always).toBeDefined();
    await act(async () => always.click());

    expect(mocks.keepAwakeSet).toHaveBeenCalledWith("always", undefined);
  });

  it("starts a set time from a preset", async () => {
    renderNav();
    await act(async () => {});

    act(() => buttonWithText("Keep awake")!.click());
    const twoHours = [...document.querySelectorAll("button")].find((b) => b.textContent === "2h")!;
    await act(async () => twoHours.click());

    expect(mocks.keepAwakeSet).toHaveBeenCalledWith("timed", 120);
  });

  const menuButton = (text: string) =>
    [...document.querySelectorAll("[data-context-menu] button")].find((b) => b.textContent === text) as
      | HTMLButtonElement
      | undefined;

  it("starts nothing from the For a set time heading, and opens Custom… on demand", async () => {
    renderNav();
    await act(async () => {});
    act(() => buttonWithText("Keep awake")!.click());

    expect(menuButton("For a set time")).toBeUndefined();
    expect(document.querySelector('[data-context-menu] input[aria-label="Hours"]')).toBeNull();
    act(() => menuButton("Custom…")!.click());
    expect(document.querySelector('[data-context-menu] input[aria-label="Hours"]')).not.toBeNull();
    expect(mocks.keepAwakeSet).not.toHaveBeenCalled();
  });

  it("offers the extra time after agents as chips, only while waiting on agents", async () => {
    renderNav();
    await act(async () => {});
    act(() => buttonWithText("Keep awake")!.click());
    expect(menuButton("15m")).toBeUndefined();
    act(() => root.unmount());

    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 1 });
    root = createRoot(container);
    renderNav();
    await act(async () => {});
    act(() => buttonWithText("Keep awake")!.click());
    await act(async () => menuButton("15m")!.click());

    expect(mocks.keepAwakeSetPrefs).toHaveBeenCalledWith({ tailMinutes: 15 });
  });

  it("closes its menu when the row is clicked again", async () => {
    renderNav();
    await act(async () => {});
    const row = buttonWithText("Keep awake")!;
    act(() => row.click());
    expect(document.querySelector("[data-context-menu]")).not.toBeNull();

    act(() => {
      row.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      row.click();
    });
    expect(document.querySelector("[data-context-menu]")).toBeNull();
  });

  it("has no row on a machine that can't be kept awake", async () => {
    mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, supported: false, power: "unsupported" });
    renderNav();
    await act(async () => {});

    expect(buttonWithText("Keep awake")).toBeUndefined();
    openMore();
    expect(buttonWithText("Keep awake")).toBeUndefined();
  });

  const hoverRow = async () => {
    act(() => {
      buttonWithText("Keep awake")!.dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }),
      );
    });
    await act(async () => vi.advanceTimersByTime(600));
  };
  const cardButton = (text: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === text && !b.closest("[data-context-menu]"));

  it("rests on the row to add an hour without the menu", async () => {
    vi.useFakeTimers();
    try {
      mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "timed", active: true, endsIn: 20 * 60_000 });
      renderNav();
      await act(async () => {});
      await hoverRow();

      expect(document.body.textContent).toContain("Kept awake");
      await act(async () => cardButton("+1 h")!.click());
      expect(mocks.keepAwakeSet).toHaveBeenCalledWith("extend", 60);
      expect(document.querySelector("[data-context-menu]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns off from the card, which has no hour to add while agents work", async () => {
    vi.useFakeTimers();
    try {
      mocks.keepAwakeState.mockResolvedValue({ ...KEEP_AWAKE, mode: "agents", active: true, agents: 1 });
      renderNav();
      await act(async () => {});
      await hoverRow();

      expect(cardButton("+1 h")).toBeUndefined();
      await act(async () => cardButton("Turn off")!.click());
      expect(mocks.keepAwakeSet).toHaveBeenCalledWith("off", undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("explains itself on hover while off", async () => {
    vi.useFakeTimers();
    try {
      renderNav();
      await act(async () => {});
      await hoverRow();

      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain("while agents work");
      expect(cardButton("Turn off")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("SidebarFooterNav Terminals agents", () => {
  const seed = (entries: StatusEntry[], titles: Record<string, string> = {}) => {
    useGlobalAgentStatus.setState({ entries });
    useTerminalTitles.setState({ byProject: { __global__: titles } });
  };

  it("lists the tabs and leaves the working shimmer to them", () => {
    const onOpenTerminalTab = vi.fn();
    seed([entry(STATUS_RUNNING, "t1")], { t1: "Mac storage" });
    renderNav({ onOpenTerminalTab });

    const terminals = buttonWithText("Terminals")!;
    expect(terminals.querySelector(".sidebar-shimmer")).toBeNull();

    const tab = buttonWithText("Mac storage");
    expect(tab?.querySelector(".sidebar-shimmer")?.textContent).toBe("Mac storage");
    act(() => tab!.click());
    expect(onOpenTerminalTab).toHaveBeenCalledWith("t1");
  });

  it("leaves a wait to its rows until they fold, and names a problem on the row", () => {
    seed([entry(STATUS_WAITING, "t1"), entry(STATUS_ERROR, "t2")]);
    renderNav();

    const terminals = buttonWithText("Terminals")!;
    expect(terminals.querySelector(".sidebar-waiting")).toBeNull();
    expect(terminals.textContent).toContain("Problem");

    act(() => byLabel("Hide agents in Terminals")!.click());
    expect(buttonWithText("Terminals")!.querySelector(".sidebar-waiting")?.textContent).toBe(
      "Terminals",
    );
  });

  it("sends an agent with no tab to the Terminals view", () => {
    const onTerminals = vi.fn();
    const onOpenTerminalTab = vi.fn();
    seed([entry(STATUS_RUNNING)]);
    renderNav({ onTerminals, onOpenTerminalTab });

    act(() => buttonWithText("Claude Code")!.click());
    expect(onTerminals).toHaveBeenCalledOnce();
    expect(onOpenTerminalTab).not.toHaveBeenCalled();
  });

  it("folds the list away from the chevron and remembers it", () => {
    seed([entry(STATUS_RUNNING, "t1")], { t1: "Mac storage" });
    renderNav();

    act(() => byLabel("Hide agents in Terminals")!.click());
    expect(buttonWithText("Mac storage")).toBeUndefined();
    expect(useCollapsedAgents.getState().collapsed.has("__global__")).toBe(true);
    expect(buttonWithText("Terminals")!.querySelector(".sidebar-shimmer")?.textContent).toBe(
      "Terminals",
    );

    act(() => byLabel("Show agents in Terminals")!.click());
    expect(buttonWithText("Mac storage")).toBeDefined();
  });

  it("keeps the list out of the More menu but the label's state in it", () => {
    seed([entry(STATUS_RUNNING, "t1")], { t1: "Mac storage" });
    useSettingsStore.setState({ sidebarNavInSidebar: [] });
    renderNav();

    openMore();
    const terminals = buttonWithText("Terminals")!;
    expect(terminals.querySelector(".sidebar-shimmer")).not.toBeNull();
    expect(buttonWithText("Mac storage")).toBeUndefined();
  });

  it("shows a plain row while no agent reports", () => {
    renderNav();

    const terminals = buttonWithText("Terminals")!;
    expect(terminals.querySelector(".sidebar-shimmer")).toBeNull();
    expect(byLabel("Hide agents in Terminals")).toBeUndefined();
  });
});
