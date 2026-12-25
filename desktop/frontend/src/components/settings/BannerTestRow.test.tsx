// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bannerTestWords, type BannerTest } from "../../bannerTest";

const bridge = vi.hoisted(() => ({
  answer: (_how: unknown) => {},
  TestBanner: vi.fn(),
  OpenNotificationSettings: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../../bridge/commands", () => bridge);
const system = vi.hoisted(() => ({ name: "macos" }));
vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  get platform() {
    return system.name;
  },
}));

import { BannerTestRow } from "./BannerTestRow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const status = () => host.querySelector("[role=status]")!.textContent;
const show = () => act(async () => root.render(<BannerTestRow />));

beforeEach(() => {
  system.name = "macos";
  bridge.TestBanner.mockImplementation(() => new Promise<BannerTest>((r) => (bridge.answer = r as never)));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it("says to leave lpm while it waits, then only that the banner was sent", async () => {
  await show();
  await act(async () => button("Send a test")!.click());
  expect(status()).toBe("Switch to another app now.");
  expect(button("Sending…")!.disabled).toBe(true);
  await act(async () => bridge.answer("sent"));
  expect(status()).toBe("Sent. If you didn't see it, macOS doesn't show lpm's banners, or a Focus is on.");
  expect(button("Send a test")!.disabled).toBe(false);
});

it("leaves System settings out on Linux", async () => {
  system.name = "linux";
  await show();
  expect(button("System settings")).toBeUndefined();
  expect(button("Send a test")).toBeDefined();
});

it("never says a banner was shown", () => {
  for (const how of ["sent", "inFront", "turnedOff", "noBanners", "noDesktop"] as const) {
    for (const p of ["macos", "windows", "linux"] as const) {
      expect(bannerTestWords(how, p)).toMatch(/^(Sent\. If you didn't see it|Not sent: )/);
    }
  }
});
