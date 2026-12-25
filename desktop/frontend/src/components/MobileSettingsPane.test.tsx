// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  PeerState: vi.fn(async () => ({ host: {}, peers: [] })),
}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));

import { MobileSettingsPane } from "./MobileSettingsPane";
import type { MachineCommands } from "./settings/machineCommands";
import { SettingsTargetContext, type SettingsTarget } from "./settings/settingsTarget";

const PHONE = {
  id: "p1", name: "Work phone", phoneName: "iPhone", createdAt: 1, connected: false, route: null, lastSeen: 2, lastRoute: null,
};
const ON = { enabled: true, running: true, port: 8765, devices: [PHONE] };

const mobile = {
  state: vi.fn(),
  setConfig: vi.fn(),
  setKeepAwake: vi.fn(),
  renameDevice: vi.fn(),
  revokeDevice: vi.fn(),
  startPairing: vi.fn(),
};
const tailnet = { state: vi.fn(), signIn: vi.fn() };

let container: HTMLDivElement;
let root: Root;

const text = () => document.body.textContent ?? "";
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const remoteControl = () => document.querySelector('[role=switch][aria-label="Remote control"]');
const wait = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function open() {
  const target = {
    machine: { kind: "peer", slug: "aabbccdd", name: "Mac Studio", attended: true, mac: true, version: "" },
    settings: {},
    update: async () => {},
    commands: { mobile, tailnet } as unknown as MachineCommands,
  } as unknown as SettingsTarget;
  await act(async () =>
    root.render(
      <SettingsTargetContext.Provider value={target}>
        <MobileSettingsPane />
      </SettingsTargetContext.Provider>,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  for (const fn of [...Object.values(mobile), ...Object.values(tailnet)]) fn.mockReset();
  tailnet.state.mockResolvedValue({ state: "off", enabled: false });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("another computer's Mobile devices page", () => {
  it("claims nothing before the first answer", async () => {
    let answer!: (state: unknown) => void;
    mobile.state.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open();
    expect(text()).toBe("Loading…");
    await act(async () => answer(ON));
    expect(text()).toContain("Work phone");
    expect(remoteControl()?.getAttribute("aria-checked")).toBe("true");
  });

  it("says why a read failed, and reads again when asked", async () => {
    mobile.state.mockRejectedValueOnce("peer request timed out").mockResolvedValue(ON);
    await open();
    expect(text()).toContain("Couldn't read Mac Studio's phones. Mac Studio took too long to answer.");
    expect(text()).not.toMatch(/Off|Set up a device/);
    expect(remoteControl()).toBeNull();
    await act(async () => button("Try again")?.click());
    expect(text()).toContain("Work phone");
    expect(text()).not.toContain("Couldn't read");
  });

  it("reads by itself once the computer is back, one read at a time", async () => {
    mobile.state.mockRejectedValueOnce("peer disconnected");
    await open();
    expect(text()).toContain("Mac Studio isn't connected right now.");
    let answer!: (state: unknown) => void;
    mobile.state.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await wait(10_000);
    expect(mobile.state).toHaveBeenCalledTimes(2);
    await act(async () => answer(ON));
    expect(text()).toContain("Work phone");
  });

  it("holds what it last read out of reach while it can't be read again", async () => {
    mobile.state.mockResolvedValueOnce(ON).mockRejectedValue("peer request timed out");
    await open();
    expect(remoteControl()?.closest("[inert]")).toBeNull();
    await wait(3000);
    expect(text()).toContain("What it said last is below.");
    expect(remoteControl()?.closest("[inert]")).not.toBeNull();
    mobile.state.mockResolvedValue(ON);
    await wait(3000);
    expect(text()).not.toContain("Couldn't read");
    expect(remoteControl()?.closest("[inert]")).toBeNull();
  });

  it("puts a switch back when neither the change nor a new read got through", async () => {
    mobile.state.mockResolvedValueOnce(ON).mockRejectedValue("peer request timed out");
    mobile.setConfig.mockRejectedValue("peer request timed out");
    await open();
    await act(async () => (remoteControl() as HTMLButtonElement).click());
    expect(remoteControl()?.getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("That change wasn't saved.");
  });

  it("doesn't let a slow old answer undo a newer one", async () => {
    let slow!: (state: unknown) => void;
    mobile.state
      .mockRejectedValueOnce("peer request timed out")
      .mockReturnValueOnce(new Promise((resolve) => (slow = resolve)))
      .mockResolvedValue(ON);
    await open();
    await wait(3000);
    await act(async () => button("Try again")?.click());
    expect(text()).toContain("Work phone");
    await act(async () => slow({ enabled: false, devices: [] }));
    expect(text()).toContain("Work phone");
  });

  it("doesn't call built-in Tailscale off when only that couldn't be read", async () => {
    mobile.state.mockResolvedValue(ON);
    tailnet.state.mockRejectedValue("unknown command");
    await open();
    expect(text()).toContain("Couldn't read whether it's on");
    expect(text()).not.toMatch(/this network only|Recommended|Set up/);
  });
});
