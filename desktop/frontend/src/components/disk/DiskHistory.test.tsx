// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PastCleaning } from "../../diskHistory";

const bridge = vi.hoisted(() => ({ DiskHistory: vi.fn(), PeerInvoke: vi.fn() }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const { DiskHistory } = await import("./DiskHistory");

const now = Math.floor(Date.now() / 1000);
const past: PastCleaning[] = [
  { at: now, by: "you", cleaned: [{ group: "simulators", name: "iPhone 16", freed: 4e9 }] },
  {
    at: now - 86_400,
    by: "lpm",
    cleaned: [
      { group: "build", name: "web", freed: 2e9 },
      { group: "caches", name: "npm", freed: 1e9 },
    ],
  },
];
let container: HTMLElement;
let root: Root;

const render = (machine: string) => act(async () => root.render(<DiskHistory machine={machine} />));
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const click = (el: Element | undefined) => act(async () => void (el as HTMLElement).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("lists each cleanup with who did it, and names what went", async () => {
  bridge.DiskHistory.mockResolvedValue(past);
  await render("");
  expect(container.textContent).toBe("Cleanup history");
  await click(button("Cleanup history"));
  expect(button("Today")?.textContent).toContain("You4 GB");
  expect(button("Yesterday")?.textContent).toContain("lpm, by itself3 GB");
  expect(container.textContent).not.toContain("iPhone 16");
  await click(button("Today"));
  expect(container.textContent).toContain("iPhone 16Unused simulators4 GB");
});

it("isn't there without a cleanup, or on a computer that keeps no list", async () => {
  bridge.DiskHistory.mockResolvedValue([]);
  await render("");
  expect(container.textContent).toBe("");
  bridge.PeerInvoke.mockRejectedValue("Command disk_history not found");
  await render("aaaaaaaa");
  expect(container.textContent).toBe("");
});
