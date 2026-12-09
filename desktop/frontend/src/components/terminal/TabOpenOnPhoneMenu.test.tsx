// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  RemoteTabPhones: vi.fn(async (): Promise<unknown> => []),
  RemoteOpenOnPhone: vi.fn(async (): Promise<unknown> => null),
}));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../notifications/toast", () => ({ toast: toasts }));
vi.mock("../ui/ContextMenuSubmenu", () => ({
  ContextMenuSubmenu: ({ label, children }: { label: string; children: ReactNode }) => (
    <div data-submenu={label}>{children}</div>
  ),
}));

import { TabOpenOnPhoneMenu } from "./TabOpenOnPhoneMenu";

let host: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent?.trim());
const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

async function render() {
  await act(async () => {
    root.render(<TabOpenOnPhoneMenu projectName="web" terminalId="lpm-3" onClose={onClose} />);
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

describe("TabOpenOnPhoneMenu", () => {
  it("offers nothing without a paired phone", async () => {
    await render();
    expect(bridge.RemoteTabPhones).toHaveBeenCalledWith("web");
    expect(host.innerHTML).toBe("");
  });

  it("offers nothing in the Terminals view, which no phone lists", async () => {
    await act(async () => {
      root.render(<TabOpenOnPhoneMenu projectName="__global__" terminalId="lpm-3" onClose={onClose} />);
    });
    expect(bridge.RemoteTabPhones).not.toHaveBeenCalled();
    expect(host.innerHTML).toBe("");
  });

  it("names the one paired phone and opens the tab on it", async () => {
    bridge.RemoteTabPhones.mockResolvedValueOnce([{ id: "d1", name: "iPhone" }]);
    await render();
    expect(buttons()).toEqual(["Open on iPhone"]);
    await act(async () => button("Open on iPhone").click());
    expect(onClose).toHaveBeenCalled();
    expect(bridge.RemoteOpenOnPhone).toHaveBeenCalledWith("web", "lpm-3", "d1");
    expect(toasts.success).toHaveBeenCalledWith("Sent to iPhone");
  });

  it("lists every phone when several are paired", async () => {
    bridge.RemoteTabPhones.mockResolvedValueOnce([
      { id: "d1", name: "iPhone" },
      { id: "d2", name: "Pixel" },
    ]);
    await render();
    expect(host.querySelector("[data-submenu]")?.getAttribute("data-submenu")).toBe("Open on");
    expect(buttons()).toEqual(["iPhone", "Pixel"]);
  });

  it("says why the tab couldn't be sent", async () => {
    bridge.RemoteTabPhones.mockResolvedValueOnce([{ id: "d1", name: "iPhone" }]);
    bridge.RemoteOpenOnPhone.mockRejectedValueOnce("That phone isn't paired anymore.");
    await render();
    await act(async () => button("Open on iPhone").click());
    expect(toasts.error).toHaveBeenCalledWith("That phone isn't paired anymore.");
  });
});
