// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  BannersKeptOff: vi.fn<() => Promise<string | null>>(),
  OpenNotificationSettings: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../../bridge/commands", async (original) => ({ ...(await original<object>()), ...bridge }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {}, EventsOnReady: async () => () => {} }));
vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  platform: "macos",
}));
vi.mock("../TelegramRow", () => ({ TelegramRow: () => null }));
vi.mock("./ProjectNotifySection", () => ({ ProjectNotifySection: () => null }));

import type { Settings } from "../../store/settings";
import { NotificationsPane } from "./NotificationsPane";
import { SettingsTargetContext, type SettingsTarget } from "./settingsTarget";

let host: HTMLDivElement;
let root: Root;
const update = vi.fn(async () => {});
const show = (settings: Partial<Settings> = {}) =>
  act(async () =>
    root.render(
      <SettingsTargetContext.Provider
        value={
          {
            machine: { kind: "local" },
            settings,
            update,
            commands: { listSystemSounds: async () => [] },
          } as unknown as SettingsTarget
        }
      >
        <NotificationsPane />
      </SettingsTargetContext.Provider>,
    ),
  );
const onlyAfter = () => host.querySelector<HTMLSelectElement>('[aria-label="Shortest turn that makes a sound"]');

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  bridge.BannersKeptOff.mockResolvedValue(null);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it("warns while the system keeps banners off, until you return with them allowed", async () => {
  bridge.BannersKeptOff.mockResolvedValue("turnedOff");
  await show();
  expect(host.textContent).toContain("macOS is not showing banners from lpm");
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "System settings")!.click());
  expect(bridge.OpenNotificationSettings).toHaveBeenCalled();
  bridge.BannersKeptOff.mockResolvedValue(null);
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(host.textContent).not.toContain("is not showing banners");
});

it("says nothing when it can't tell", async () => {
  bridge.BannersKeptOff.mockRejectedValue("no answer");
  await show();
  expect(host.textContent).not.toContain("is not showing banners");
});

it("offers the shortest turn worth a sound, any length to start with", async () => {
  await show();
  expect(onlyAfter()!.value).toBe("0");
  expect(onlyAfter()!.options[0].textContent).toBe("Any length");
  await act(async () => {
    onlyAfter()!.value = "60";
    onlyAfter()!.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(update).toHaveBeenCalledWith({ doneSoundAfter: 60 });
  await show({ doneSoundAfter: 300 });
  expect(onlyAfter()!.value).toBe("300");
});

it("hides that while finishing makes no sound", async () => {
  await show({ doneSound: "none" });
  expect(onlyAfter()).toBeNull();
  await show({ notificationChannels: { agentDone: { sound: false } } });
  expect(onlyAfter()).toBeNull();
});
