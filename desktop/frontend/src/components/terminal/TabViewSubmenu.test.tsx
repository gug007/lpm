// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSettingsStore } from "../../store/settings";

vi.mock("../ui/ContextMenuSubmenu", () => ({ ContextMenuSubmenu: ({ children }: { children: ReactNode }) => children }));

import { TabViewSubmenu } from "./TabViewSubmenu";

let host: HTMLDivElement;
let root: Root;
const was = useSettingsStore.getState().update;
const update = vi.fn(async () => {});
const onClose = vi.fn();

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useSettingsStore.setState({ update, chatView: undefined });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<TabViewSubmenu onClose={onClose} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useSettingsStore.setState({ update: was, chatView: undefined });
});

const item = (label: string) => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === label)!;

it("ticks the view the chat is in", async () => {
  expect(item("Normal").getAttribute("aria-checked")).toBe("true");
  await act(async () => useSettingsStore.setState({ chatView: "detailed" }));
  expect(item("Normal").getAttribute("aria-checked")).toBe("false");
  expect(item("Detailed").getAttribute("aria-checked")).toBe("true");
});

it("shows the chat in the view picked, in one change", async () => {
  await act(async () => item("Focus").click());
  expect(update).toHaveBeenCalledExactlyOnceWith({ chatView: "focus", agentTabView: "conversation" });
  expect(onClose).toHaveBeenCalled();
});
