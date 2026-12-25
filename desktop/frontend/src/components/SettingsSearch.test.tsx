// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", async (orig) => ({
  ...(await orig<typeof import("../platform")>()),
  isMac: true,
  isLinux: false,
  isWindows: false,
}));

import { buildSearchEntries, matchSettings } from "../settings-registry";
import { groupSearchResults } from "../settingsSearchHits";
import { settingShortcutKeys } from "../settingsShortcutKeys";
import { settingsFromFile } from "../store/settings";
import { SettingsSearch } from "./SettingsSearch";

const entries = buildSearchEntries({ experimentalTTS: true, mac: true });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(query: string, openedId: string | null = null, onActivate = vi.fn(), onQueryChange = vi.fn()) {
  act(() =>
    root.render(
      <SettingsSearch
        query={query}
        onQueryChange={onQueryChange}
        results={matchSettings(entries, query)}
        hints={["sound", "port"]}
        openedId={openedId}
        keysOf={(entry) => settingShortcutKeys(entry.id, settingsFromFile({ hotkeys: { renameProject: "cmd+alt+j" } }))}
        onActivate={onActivate}
      />,
    ),
  );
  return { onActivate, onQueryChange };
}

function press(key: string) {
  const input = container.querySelector("input")!;
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("SettingsSearch", () => {
  it("shows results under their pages and says why a keyword matched", () => {
    render("caffeinate");
    const text = container.textContent ?? "";
    expect(text).toContain("Mobile devices");
    expect(text).toContain("Connections");
    expect(text).toContain("Matched “caffeinate” in: caffeinate");
    expect(text).not.toContain("Settings ›");
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toContain("caffeinate");
  });

  it("walks the results in the order they're shown", () => {
    const { onActivate } = render("caffeinate");
    const shown = groupSearchResults(matchSettings(entries, "caffeinate"), "caffeinate").flatMap((g) =>
      g.hits.map((h) => h.entry.id),
    );
    press("ArrowDown");
    press("Enter");
    expect(onActivate).toHaveBeenCalledWith(expect.objectContaining({ id: shown[1] }));
  });

  it("marks the matched part of a label", () => {
    render("them");
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toContain("Them");
  });

  it("marks the page's own name in its heading", () => {
    render("notifications");
    const heading = container.querySelector('[role="group"][aria-label="Notifications"] > div')!;
    expect(heading.querySelector("mark")?.textContent).toBe("Notifications");
  });

  it("shows a shortcut's keys, the person's own where they changed them, and nothing on other settings", () => {
    render("project");
    const keys = (label: string) => {
      const result = [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;
      return [...result.querySelectorAll("kbd")].map((k) => k.textContent);
    };
    expect(keys("Rename project")).toEqual(["⌘", "⌥", "J"]);
    expect(keys("Jump to a project")).toEqual(["⌘", "1–9"]);
    expect(keys("Project rows")).toEqual([]);
  });

  it("marks the opened result, whatever the arrow keys are on", () => {
    const shown = groupSearchResults(matchSettings(entries, "theme"), "theme").flatMap((g) => g.hits.map((h) => h.entry));
    render("theme", shown[0].id);
    press("ArrowDown");
    const marked = [...container.querySelectorAll('[aria-current="true"]')];
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain(shown[0].label);
  });

  it("goes on with the arrow keys from a clicked result", () => {
    const { onActivate } = render("theme");
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('[role="group"] button')];
    act(() => {
      buttons[2].dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      buttons[2].click();
    });
    expect(document.activeElement).toBe(container.querySelector("input"));
    press("ArrowDown");
    press("Enter");
    const opened = onActivate.mock.calls.map(([entry]) => entry.label);
    expect(buttons[2].textContent).toContain(opened[0]);
    expect(buttons[3].textContent).toContain(opened[1]);
  });

  it("clears with the button and with Esc, and keeps the cursor in the box", () => {
    const { onQueryChange } = render("theme");
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Clear search"]')!.click());
    press("Escape");
    expect(onQueryChange.mock.calls).toEqual([[""], [""]]);
    expect(document.activeElement).toBe(container.querySelector("input"));
  });

  describe("the Find shortcut", () => {
    const find = (target: EventTarget, mods: KeyboardEventInit = { metaKey: true }) => {
      const event = new KeyboardEvent("keydown", { key: "f", code: "KeyF", bubbles: true, cancelable: true, ...mods });
      act(() => void target.dispatchEvent(event));
      return event;
    };

    it("lands in the box with its word selected, before anything behind Settings hears it", () => {
      render("theme");
      const behind = vi.fn();
      window.addEventListener("keydown", behind);
      find(document.body);
      window.removeEventListener("keydown", behind);
      const input = container.querySelector("input")!;
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
      expect(behind).not.toHaveBeenCalled();
    });

    it("shows its keys only in the empty box", () => {
      render("");
      expect(container.querySelector("kbd")?.textContent).toBe("⌘F");
      render("zzzz");
      expect(container.querySelector("kbd")).toBeNull();
    });

    it("leaves the config editor, an open dialog and a Mac's ⌃F alone", () => {
      render("");
      const editor = document.createElement("div");
      editor.innerHTML = '<div class="monaco-editor"><textarea></textarea></div>';
      document.body.appendChild(editor);
      expect(find(editor.querySelector("textarea")!).defaultPrevented).toBe(false);
      editor.innerHTML = '<div data-modal-overlay><div role="dialog" aria-modal="true"></div></div>';
      expect(find(document.body).defaultPrevented).toBe(false);
      expect(find(container.querySelector("input")!, { ctrlKey: true }).defaultPrevented).toBe(false);
      editor.remove();
      expect(document.activeElement).not.toBe(container.querySelector("input"));
    });
  });

  it("suggests other searches when nothing matches", () => {
    const { onQueryChange } = render("zzzz");
    expect(container.textContent).toContain("No matches for “zzzz”.");
    const hint = [...container.querySelectorAll("button")].find((b) => b.textContent === "“port”")!;
    act(() => hint.click());
    expect(onQueryChange).toHaveBeenCalledWith("port");
  });
});
