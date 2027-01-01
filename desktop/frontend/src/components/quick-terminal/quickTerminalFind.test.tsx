// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ hide: vi.fn(async () => {}), write: vi.fn(async () => {}), paneFocus: vi.fn() }));

vi.mock("../../../bridge/commands", () => ({
  HideQuickTerminal: h.hide,
  TerminalForegroundCommand: async () => "zsh",
  WriteTerminal: h.write,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../store/settings", () => ({ getSettings: () => ({}), saveSettings: vi.fn() }));
vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  isMac: true,
}));

import { useTerminalCommands } from "../../store/terminalCommands";
import type { InteractivePaneHandle } from "../InteractivePane";
import { useQuickTerminalEscape } from "./useQuickTerminalEscape";
import { useQuickTerminalFind } from "./useQuickTerminalFind";

let host: HTMLDivElement;
let root: Root;

function Window({ shown }: { shown: boolean }) {
  const pane = useRef({ findTarget: () => null, focus: h.paneFocus } as unknown as InteractivePaneHandle);
  const box = useRef<HTMLDivElement>(null);
  const find = useQuickTerminalFind("g-1", shown, pane);
  useQuickTerminalEscape("g-1", box, find.active ? find.close : null);
  return (
    <>
      <div ref={box}>
        {find.active && <input aria-label="find" />}
        <textarea aria-label="shell" />
      </div>
      <textarea aria-label="input" defaultValue="half a prompt" />
    </>
  );
}

const show = (shown = true) => act(() => root.render(<Window shown={shown} />));
const field = (label: string) => host.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const press = (label: string, key: string, mods: KeyboardEventInit = {}) =>
  act(() => {
    const el = field(label)!;
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }));
  });

beforeEach(() => {
  vi.clearAllMocks();
  useTerminalCommands.setState({ atPrompt: { "g-1": true } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  show();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("opens on ⌘F, from the input too, and leaves ⌃F to the shell", () => {
  press("shell", "f", { ctrlKey: true });
  expect(field("find")).toBeNull();
  press("input", "f", { metaKey: true });
  expect(field("find")).not.toBeNull();
});

it("closes on the first Esc, giving the cursor back, and hides on the next", () => {
  press("shell", "f", { metaKey: true });
  press("find", "Escape");
  expect(field("find")).toBeNull();
  expect(document.activeElement).toBe(field("shell"));
  expect(h.hide).not.toHaveBeenCalled();
  press("shell", "Escape");
  expect(h.hide).toHaveBeenCalledOnce();
});

it("closes from the input and while a program runs, with Esc reaching neither", () => {
  useTerminalCommands.setState({ atPrompt: { "g-1": false } });
  for (const from of ["input", "shell"]) {
    press("shell", "f", { metaKey: true });
    press(from, "Escape");
    expect(field("find")).toBeNull();
  }
  expect(h.hide).not.toHaveBeenCalled();
  expect(h.write).not.toHaveBeenCalled();
});

it("closes when the window hides", () => {
  press("shell", "f", { metaKey: true });
  show(false);
  show();
  expect(field("find")).toBeNull();
});
