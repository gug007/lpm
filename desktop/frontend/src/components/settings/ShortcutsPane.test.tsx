// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "../../store/settings";
import type { MachineCommands } from "./machineCommands";

vi.mock("../../../bridge/commands", () => ({ SetQuickTerminal: vi.fn(), QuickTerminalStatus: vi.fn(async () => null) }));
vi.mock("../../platform", async (orig) => ({
  ...(await orig<typeof import("../../platform")>()),
  isMac: true,
  isLinux: false,
  isWindows: false,
}));

import { LOCAL_MACHINE } from "../../settingsMachine";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { settingsFromFile } from "../../store/settings";
import { installShortcutTrap } from "../../shortcutTrap";
import { SettingsTargetContext } from "./settingsTarget";
import { ShortcutsPane } from "./ShortcutsPane";

const update = vi.fn(async (_patch: Partial<Settings>) => {});
const appShortcut = vi.fn();
let host: HTMLDivElement;
let root: Root;

function Page({ hotkeys }: { hotkeys?: Settings["hotkeys"] }) {
  useKeyboardShortcut([{ key: "j", meta: true }, { key: "Tab", meta: true }], appShortcut, true, true);
  return (
    <SettingsTargetContext.Provider
      value={{ machine: LOCAL_MACHINE, settings: settingsFromFile({ hotkeys }), update, commands: {} as MachineCommands }}
    >
      <input aria-label="Search settings" />
      <ShortcutsPane />
    </SettingsTargetContext.Provider>
  );
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.clearAllMocks();
  installShortcutTrap();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<Page />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const row = (id: string) => host.querySelector<HTMLElement>(`[data-settings-row="shortcut.${id}"]`)!;
const recorder = (id: string) => row(id).querySelector<HTMLButtonElement>('button[aria-label^="Change"], button[aria-label^="Press"]')!;
const waiting = () =>
  [...host.querySelectorAll<HTMLElement>("[data-settings-row]")]
    .filter((el) => el.textContent?.includes("Press keys…"))
    .map((el) => el.dataset.settingsRow);

const pointer = (type: string, target: EventTarget, init: PointerEventInit = {}) =>
  act(() => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, ...init })));

/** A click as the mouse makes it, up to where the page has settled. */
function click(target: HTMLElement) {
  pointer("pointerdown", target, { buttons: 1 });
  pointer("pointerup", target);
  act(() => target.click());
  act(() => vi.runAllTimers());
}

function press(key: string, mods: KeyboardEventInit = {}, target: EventTarget = document.body) {
  const event = new KeyboardEvent("keydown", { key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true, ...mods });
  act(() => void target.dispatchEvent(event));
  return event;
}

const CMD_ALT_J = { metaKey: true, altKey: true };

describe("changing a shortcut", () => {
  it("gives the keys to the one clicked last, and only to it", () => {
    click(recorder("renameProject"));
    click(recorder("duplicateProject"));
    expect(waiting()).toEqual(["shortcut.duplicateProject"]);
    press("j", CMD_ALT_J);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0].hotkeys).toMatchObject({ duplicateProject: "cmd+alt+j", renameProject: "cmd+r" });
    expect(waiting()).toEqual([]);
  });

  it("lets only one wait when a screen reader presses the second", () => {
    act(() => recorder("renameProject").click());
    act(() => recorder("duplicateProject").click());
    expect(waiting()).toEqual(["shortcut.duplicateProject"]);
  });

  it("stops on a click elsewhere, which then takes the typing", () => {
    const search = host.querySelector("input")!;
    click(recorder("renameProject"));
    click(search);
    expect(waiting()).toEqual([]);
    expect(press("j", {}, search).defaultPrevented).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("keeps the rows where they are until the click that stops it is over", () => {
    click(recorder("renameProject"));
    pointer("pointerdown", recorder("deleteProject"), { buttons: 1 });
    pointer("pointerup", recorder("deleteProject"));
    expect(waiting()).toEqual(["shortcut.renameProject"]);
    act(() => vi.runAllTimers());
    expect(waiting()).toEqual([]);
  });

  it("stops when a press never lifts here, as one that drags the window", () => {
    click(recorder("renameProject"));
    pointer("pointerdown", host, { buttons: 1 });
    pointer("pointermove", host, { buttons: 1 });
    act(() => vi.runAllTimers());
    expect(waiting()).toEqual(["shortcut.renameProject"]);
    pointer("pointermove", host, { buttons: 0 });
    act(() => vi.runAllTimers());
    expect(waiting()).toEqual([]);
  });

  it("stops on a second click, on Esc and when the window loses focus", () => {
    const stops: (() => void)[] = [
      () => click(recorder("renameProject")),
      () => void press("Escape"),
      () => act(() => void window.dispatchEvent(new Event("blur"))),
    ];
    for (const stop of stops) {
      click(recorder("renameProject"));
      expect(waiting()).toEqual(["shortcut.renameProject"]);
      stop();
      expect(waiting()).toEqual([]);
    }
    expect(update).not.toHaveBeenCalled();
  });

  it("holds lpm's own shortcuts back only while one waits", () => {
    press("j", { metaKey: true });
    expect(appShortcut).toHaveBeenCalledOnce();
    appShortcut.mockClear();
    click(recorder("renameProject"));
    press("Tab", { ctrlKey: true });
    expect(appShortcut).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(row("renameProject").textContent).toContain("is reserved by lpm");
    press("Escape");
    press("j", { metaKey: true });
    expect(appShortcut).toHaveBeenCalledOnce();
  });

  it("takes the keys away with No keys, and reads Off until new ones are set", async () => {
    expect(host.textContent).not.toContain("No keys");
    click(recorder("deleteProject"));
    const noKeys = [...row("deleteProject").querySelectorAll("button")].find((b) => b.textContent === "No keys")!;
    click(noKeys);
    expect(waiting()).toEqual([]);
    const { hotkeys } = update.mock.calls[0][0];
    expect(hotkeys).toMatchObject({ deleteProject: "off", renameProject: "cmd+r" });

    await act(async () => root.render(<Page hotkeys={hotkeys} />));
    expect(recorder("deleteProject").textContent).toBe("Off");
    expect(recorder("deleteProject").getAttribute("aria-label")).toBe("Change shortcut, now off");
    // What held the keys has let go of them.
    click(recorder("renameProject"));
    press("Backspace", { metaKey: true, shiftKey: true });
    expect(update.mock.calls[1][0].hotkeys).toMatchObject({ renameProject: "cmd+shift+backspace" });

    click(row("deleteProject").querySelector<HTMLButtonElement>('[aria-label="Reset to the default shortcut"]')!);
    expect(update.mock.calls[2][0].hotkeys).toMatchObject({ deleteProject: "cmd+shift+backspace" });
  });

  it("lets go of the keys when the page goes away", () => {
    click(recorder("renameProject"));
    act(() => root.render(null));
    expect(press("j").defaultPrevented).toBe(false);
  });
});
