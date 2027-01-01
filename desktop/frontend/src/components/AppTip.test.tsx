// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ settings: {} as Record<string, unknown>, full: false }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {}, EventsEmit: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  LoadSettings: async () => disk.settings,
  SaveSettings: async (settings: Record<string, unknown>) => {
    if (disk.full) throw "No space left on the disk";
    disk.settings = settings;
  },
}));
vi.mock("../openMainView", () => ({ openMainView: vi.fn() }));
const toast = vi.hoisted(() => vi.fn((_text: string, _opts?: { action: { label: string; onClick: () => void } }) => {}));
const error = vi.hoisted(() => vi.fn());
vi.mock("../notifications/toast", () => ({ toast: Object.assign(toast, { error }) }));

import { useSettingsStore } from "../store/settings";
import { AppTip } from "./AppTip";
import { footerCardButton, openFooterCard } from "./lessons/footerCardTesting";

let host: HTMLDivElement;
let root: Root;

const shown = () => [...host.querySelectorAll(".app-tip-in")].map((tip) => tip.textContent);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  toast.mockClear();
  disk.settings = {};
  useSettingsStore.setState({ appTipsDismissed: undefined });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <AppTip />
        <AppTip />
      </>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

it("goes on to the next tip with its card still up", async () => {
  await openFooterCard(host.querySelector(".app-tip-in")!);
  const card = document.querySelector(".tooltip-in");
  for (let i = 0; i < 4; i++) {
    const [before] = shown();
    await act(async () => footerCardButton("Next tip")!.click());
    expect(shown()[0]).not.toBe(before);
    expect(document.querySelector(".tooltip-in")).toBe(card);
  }
});

it("hides the tips everywhere, until Undo", async () => {
  expect(shown()).toHaveLength(2);
  await openFooterCard(host.querySelector(".app-tip-in")!);
  await act(async () => footerCardButton("Hide tips")!.click());
  expect(shown()).toEqual([]);
  expect(document.querySelector(".tooltip-in")).toBeNull();
  expect(disk.settings.appTipsDismissed).toBe(true);
  const [text, options] = toast.mock.calls[0];
  expect(text).toBe("Tips are hidden. You can show them again in Settings › Terminal");
  expect(options!.action.label).toBe("Undo");
  await act(async () => options!.action.onClick());
  expect(shown()).toHaveLength(2);
  expect(disk.settings.appTipsDismissed).toBe(false);
  const [before] = shown();
  await act(async () => vi.advanceTimersByTime(9000));
  expect(shown()[0]).not.toBe(before);
});

it("doesn't say they're hidden when that couldn't be saved", async () => {
  disk.full = true;
  await openFooterCard(host.querySelector(".app-tip-in")!);
  await act(async () => footerCardButton("Hide tips")!.click());
  disk.full = false;
  expect(error).toHaveBeenCalledWith("No space left on the disk");
  expect(toast).not.toHaveBeenCalled();
});
