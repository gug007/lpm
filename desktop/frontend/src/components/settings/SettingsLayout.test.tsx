// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./SettingsPanes", () => ({ SettingsPanes: ({ tab }: { tab: string }) => <p data-page={tab} /> }));
vi.mock("./revealSettingsRow", () => ({ revealSettingsRow: vi.fn() }));
vi.mock("../GlobalConfigEditor", () => ({ GlobalConfigEditor: () => <p data-page="global-config" /> }));

import { LOCAL_MACHINE, type SettingsMachine } from "../../settingsMachine";
import { settingActs } from "../../palette/acts";
import { settingsFromFile } from "../../store/settings";
import { useAppStore } from "../../store/app";
import { useDisk } from "../../store/disk";
import { useSettingsReturn } from "../../store/settingsReturn";
import { NO_SETTINGS_SEARCH } from "../../store/settingsSearch";
import { backToSettings } from "../../settingsVisit";
import type { ProjectInfo } from "../../types";
import type { MachineCommands } from "./machineCommands";
import { revealSettingsRow } from "./revealSettingsRow";
import { SettingsLayout } from "./SettingsLayout";

const PEER: SettingsMachine = { kind: "peer", slug: "aabbccdd", name: "Studio", attended: true, mac: true, version: "0.8.0" };
const commands = {} as MachineCommands;
const update = async () => {};

let host: HTMLDivElement;
let root: Root;

function render(machine: SettingsMachine = LOCAL_MACHINE) {
  act(() =>
    root.render(
      <SettingsLayout
        key={machine.kind}
        machine={machine}
        target={{ machine, settings: settingsFromFile({}), update, commands }}
        picker={null}
        onNavigate={useAppStore.getState().navigateSettings}
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAppStore.setState({ view: "settings", settingsTab: "general", settingsMachine: null, settingsSearch: NO_SETTINGS_SEARCH });
  useSettingsReturn.setState({ from: "stats" });
  render();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const box = () => host.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!;
const page = () => host.querySelector<HTMLElement>("[data-page]")?.dataset.page;
const marked = () => [...host.querySelectorAll('[aria-current="true"]')].map((el) => el.querySelector("span span")?.textContent);
const results = () => [...host.querySelectorAll<HTMLButtonElement>('[role="group"] button')];
const headings = () => [...host.querySelectorAll('[role="group"]')].map((el) => el.getAttribute("aria-label"));
const result = (label: string) => results().find((b) => b.textContent?.startsWith(label))!;

function search(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), text);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function press(key: string, target: EventTarget = document.body) {
  act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
}

describe("searching Settings", () => {
  it("keeps the word and the list while results are opened one after another", () => {
    search("sidebar");
    const found = results().length;
    act(() => result("Keep pinned tabs in the sidebar").click());
    expect(page()).toBe("agents");
    expect(marked()).toEqual(["Keep pinned tabs in the sidebar"]);
    act(() => result("Show usage in the sidebar").click());
    expect(page()).toBe("accounts");
    expect(marked()).toEqual(["Show usage in the sidebar"]);
    expect(box().value).toBe("sidebar");
    expect(results()).toHaveLength(found);
  });

  it("goes to the row only once the nav has its full width", async () => {
    search("theme");
    let widened = () => {};
    const finished = new Promise<void>((resolve) => (widened = resolve));
    host.querySelector("nav")!.getAnimations = () => [{ finished } as unknown as Animation];
    vi.mocked(revealSettingsRow).mockClear();
    await act(async () => result("Theme").click());
    expect(revealSettingsRow).not.toHaveBeenCalled();
    await act(async () => widened());
    expect(revealSettingsRow).toHaveBeenCalledWith("general.theme");
  });

  it("marks Global config while its editor shows, and a row again once its page is back", () => {
    search("global config");
    act(() => result("Global config").click());
    expect(page()).toBe("global-config");
    expect(marked()).toEqual(["Global config"]);
    search("theme");
    expect(marked()).toEqual([]);
    act(() => result("Theme").click());
    expect(page()).toBe("general");
    expect(marked()).toEqual(["Theme"]);
  });

  it("lists the settings on the Disk space page, and opens it at the automatic cleanup", () => {
    for (const word of ["disk", "clean", "cache", "space"]) {
      search(word);
      expect(result("Clean up automatically")).toBeDefined();
      expect(result("Also clean up when free space is low")).toBeDefined();
      expect(result("Disk space")).toBeDefined();
    }
    act(() => result("Clean up automatically").click());
    expect(useAppStore.getState().view).toBe("disk");
    expect(useDisk.getState().automaticFirst).toBe(true);
    expect(useSettingsReturn.getState()).toEqual({ from: "stats", visiting: "disk" });
  });

  it("lists what is outside Settings last, and has the search still there on the way back", () => {
    useAppStore.setState({ projects: [{ name: "shop", root: "/shop", isRemote: false } as ProjectInfo], selected: "shop" });
    search("cache");
    expect(host.textContent).toContain("No setting matches “cache”.");
    expect(headings()).toEqual(["Elsewhere"]);
    search("disk");
    expect(headings().at(-1)).toBe("Elsewhere");

    for (const word of ["password", "sign-ins"]) {
      search(word);
      expect(result("Browser & Sign-ins").textContent).toContain("shop");
      expect(headings().at(-1)).toBe("Elsewhere");
    }
    act(() => result("Browser & Sign-ins").click());
    expect(useAppStore.getState()).toMatchObject({
      view: "projects",
      selected: "shop",
      pendingDetailView: { projectName: "shop", view: "sites" },
    });
    useAppStore.setState({ settingsSearch: NO_SETTINGS_SEARCH });
    act(() => backToSettings());
    expect(useAppStore.getState().view).toBe("settings");
    expect(box().value).toBe("sign-ins");
  });

  it("offers no Browser & Sign-ins page where no project has one", () => {
    useAppStore.setState({ projects: [{ name: "box", root: "/box", isRemote: true } as ProjectInfo], selected: "box" });
    search("sign-ins");
    expect(result("Browser & Sign-ins")).toBeUndefined();
  });

  it("takes the mark off once a link on the page leads elsewhere", () => {
    search("theme");
    act(() => result("Theme").click());
    act(() => useAppStore.getState().setSettingsTab("git"));
    expect(marked()).toEqual([]);
    expect(box().value).toBe("theme");
  });

  it("clears the search on the first Esc and leaves on the second, wherever the focus is", () => {
    search("theme");
    act(() => result("Theme").click());
    press("Escape");
    expect(box().value).toBe("");
    expect(useAppStore.getState().view).toBe("settings");
    press("Escape");
    expect(useAppStore.getState().view).toBe("stats");
  });

  it("starts over when Settings is opened at a setting from elsewhere", () => {
    search("theme");
    act(() => result("Theme").click());
    act(() => settingActs.row("general", "general.interfaceSize"));
    expect(box().value).toBe("");
    search("theme");
    act(() => settingActs.view("global-config"));
    expect(box().value).toBe("");
    expect(page()).toBe("global-config");
  });

  it("looks for the same word in another computer's settings", () => {
    search("sidebar");
    act(() => result("Keep pinned tabs in the sidebar").click());
    const here = results().length;
    render(PEER);
    expect(box().value).toBe("sidebar");
    expect(results().length).toBeGreaterThan(0);
    expect(results().length).toBeLessThan(here);
  });
});
