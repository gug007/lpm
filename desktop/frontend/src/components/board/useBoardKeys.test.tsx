// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return {
    useAppStore: create<{ view: string; setView: (view: string) => void }>((set) => ({
      view: "projects",
      setView: (view) => set({ view }),
    })),
  };
});

import { useActionShortcuts } from "../../hooks/useActionShortcuts";
import { matchesShortcut } from "../../hooks/useKeyboardShortcut";
import { useAppStore } from "../../store/app";
import { useBoard } from "../../store/board";
import { useSettingsStore } from "../../store/settings";
import type { ActionInfo } from "../../types";
import { BOARD_CHORD, useBoardKeys } from "./useBoardKeys";

let root: Root;

function Harness({ actions = [] }: { actions?: ActionInfo[] }) {
  useActionShortcuts(actions, run, true);
  useBoardKeys();
  return null;
}

const run = vi.fn();
const view = () => useAppStore.getState().view;

function press(key: string, modifiers: KeyboardEventInit = {}, target: Element = document.body) {
  const event = new KeyboardEvent("keydown", { key, ...modifiers, bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function render(actions?: ActionInfo[]) {
  act(() => root.render(<Harness actions={actions} />));
}

beforeEach(() => {
  useSettingsStore.setState({ hotkeys: undefined });
  useAppStore.setState({ view: "projects" });
  useBoard.setState({ chat: null });
  run.mockClear();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

describe("the board keys", () => {
  it("shows the board with ⌘⇧B and goes back with it", () => {
    render();
    expect(press("b", { metaKey: true, shiftKey: true }).defaultPrevented).toBe(true);
    expect(view()).toBe("board");
    press("b", { metaKey: true, shiftKey: true });
    expect(view()).toBe("projects");
  });

  it("closes a chat open over the board with ⌘⇧B and stays on the board", () => {
    act(() => useAppStore.setState({ view: "board" }));
    useBoard.setState({ chat: { key: "web:t1", project: "web", terminalId: "t1" } });
    render();
    const xterm = document.createElement("div");
    xterm.className = "xterm";
    document.body.append(xterm);
    expect(press("b", { metaKey: true, shiftKey: true }, xterm).defaultPrevented).toBe(true);
    expect(useBoard.getState().chat).toBeNull();
    expect(view()).toBe("board");
    press("b", { metaKey: true, shiftKey: true });
    expect(view()).toBe("projects");
  });

  it("leaves ⌘B and ⌃⇧B alone", () => {
    render();
    press("b", { metaKey: true });
    press("b", { ctrlKey: true, shiftKey: true });
    expect(view()).toBe("projects");
  });

  it("drops a chat left open over the board on the way in", () => {
    useBoard.setState({ chat: { key: "web:t1", project: "web", terminalId: "t1" } });
    render();
    press("b", { metaKey: true, shiftKey: true });
    expect(view()).toBe("board");
    expect(useBoard.getState().chat).toBeNull();
  });

  it("goes back on Esc, and only from the board", () => {
    render();
    press("Escape");
    expect(view()).toBe("projects");

    act(() => useAppStore.setState({ view: "board" }));
    expect(press("Escape").defaultPrevented).toBe(true);
    expect(view()).toBe("projects");
  });

  it("leaves Esc to an open chat, a menu and a field", () => {
    act(() => useAppStore.setState({ view: "board" }));
    useBoard.setState({ chat: { key: "web:t1", project: "web", terminalId: "t1" } });
    render();
    press("Escape");
    expect(view()).toBe("board");

    act(() => useBoard.setState({ chat: null }));
    const menu = document.createElement("div");
    menu.setAttribute("data-context-menu", "");
    document.body.append(menu);
    press("Escape");
    expect(view()).toBe("board");
    menu.remove();

    const field = document.createElement("input");
    document.body.append(field);
    press("Escape", {}, field);
    expect(view()).toBe("board");
  });

  it("stays with the action or the hotkey already on ⌘⇧B", () => {
    render([{ name: "build", cmd: "make", shortcut: "cmd+shift+b" } as ActionInfo]);
    press("b", { metaKey: true, shiftKey: true });
    expect(run).toHaveBeenCalledOnce();
    expect(view()).toBe("projects");

    render();
    useSettingsStore.setState({ hotkeys: { dictate: "cmd+shift+b" } });
    press("b", { metaKey: true, shiftKey: true });
    expect(view()).toBe("projects");
  });

  it("is Ctrl+Alt+Shift+B off macOS, apart from the sidebar's Ctrl+Shift+B", () => {
    const b = (mods: KeyboardEventInit) => new KeyboardEvent("keydown", { key: "B", code: "KeyB", ctrlKey: true, ...mods });
    const sidebar = { key: "b", meta: true, shift: false };
    expect(matchesShortcut(b({ altKey: true, shiftKey: true }), BOARD_CHORD, false)).toBe(true);
    expect(matchesShortcut(b({ shiftKey: true }), BOARD_CHORD, false)).toBe(false);
    expect(matchesShortcut(b({ shiftKey: true }), sidebar, false)).toBe(true);
    expect(matchesShortcut(b({ altKey: true, shiftKey: true }), sidebar, false)).toBe(false);
  });
});
