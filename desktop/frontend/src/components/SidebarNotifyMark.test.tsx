// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectNotifyMap } from "../projectNotify";
import { HOUR } from "../sendLater/time";

const update = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => ({ PickAudioFile: vi.fn(), PlaySoundPreview: vi.fn() }));
vi.mock("../store/overlay", () => ({ useOverlay: () => {} }));
vi.mock("../store/settings", async () => {
  const { create } = await import("zustand");
  const useSettingsStore = create(() => ({ projectNotify: undefined as ProjectNotifyMap | undefined, update }));
  return { useSettingsStore, getSettings: () => useSettingsStore.getState() };
});

import { useMuteDialog } from "../store/muteDialog";
import { useSettingsStore } from "../store/settings";
import { SidebarNotifyMark } from "./SidebarNotifyMark";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NAME = "peer-studio-docs-site";
const onRow = vi.fn();
const onRowPress = vi.fn();
let root: Root;

const bell = () => document.querySelector<HTMLButtonElement>("[aria-haspopup=menu]");
const item = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;

async function show(projectNotify: ProjectNotifyMap, passive = false) {
  useSettingsStore.setState({ projectNotify });
  await act(async () =>
    root.render(
      <div onClick={onRow} onPointerDown={onRowPress}>
        <SidebarNotifyMark projectName={NAME} label="docs-site" passive={passive} />
      </div>,
    ),
  );
}

async function press(el: HTMLElement) {
  await act(async () => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.click();
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

describe("SidebarNotifyMark", () => {
  it("unmutes a connected computer's project, never pressing the row", async () => {
    await show({ [NAME]: { level: "waiting", mutedUntil: Date.now() + HOUR } });
    expect(bell()!.getAttribute("aria-label")).toMatch(/^Muted until .+: docs-site$/);
    await press(bell()!);
    expect(bell()!.getAttribute("aria-expanded")).toBe("true");
    await press(item("Unmute"));
    expect(update).toHaveBeenCalledWith({ projectNotify: { [NAME]: { level: "waiting" } } });
    expect(onRow).not.toHaveBeenCalled();
    expect(onRowPress).not.toHaveBeenCalled();
    expect(document.querySelector("[data-context-menu]")).toBeNull();
  });

  it("offers a longer mute in the dialog the project's menu opens", async () => {
    await show({ [NAME]: { mutedUntil: Date.now() + HOUR } });
    await press(bell()!);
    await press(item("Mute for longer…"));
    expect(useMuteDialog.getState().request).toMatchObject({ name: NAME, label: "docs-site" });
  });

  it("turns a quieter project's notifications back on", async () => {
    await show({ [NAME]: { level: "off" } });
    await press(bell()!);
    expect(item("Unmute")).toBeUndefined();
    await press(item("Turn notifications back on"));
    expect(update).toHaveBeenCalledWith({ projectNotify: undefined });
  });

  it("leaves the click to a row being ticked", async () => {
    await show({ [NAME]: { level: "off" } }, true);
    expect(bell()).toBeNull();
  });
});
