// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DiskItem } from "../../diskItems";

const h = vi.hoisted(() => ({ see: (_: boolean) => {}, clean: vi.fn(async () => {}) }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./DiskAutomatic", () => ({ DiskAutomatic: () => null }));
vi.mock("./DiskOthers", () => ({ DiskOthers: () => null }));
vi.mock("./DiskLeftAlone", () => ({ DiskLeftAlone: () => null }));
vi.mock("./DiskAddFolder", () => ({ DiskAddFolder: () => null }));
vi.mock("../settings/SettingsMachinePicker", () => ({ SettingsMachinePicker: () => null }));

const { useDisk } = await import("../../store/disk");
const { DiskView } = await import("./DiskView");

const build = (name: string, bytes: number, tick = true): DiskItem => ({
  id: `build/${name}`, group: "build", name, project: name, bytes, usedAt: null, tick,
});
let container: HTMLElement;
let root: Root;
const button = (name: string) => [...document.body.querySelectorAll("button")].filter((b) => b.textContent === name);
const header = () => container.querySelector("header")!.textContent;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("IntersectionObserver", class {
    constructor(tell: (cards: { isIntersecting: boolean }[]) => void) {
      h.see = (isIntersecting) => tell([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  });
  useDisk.setState({ items: [build("web", 3e9), build("api", 2e9)], checkedAt: Date.now(), run: null, cleanThese: h.clean });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<DiskView />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("keeps the total and Clean up in the header only while the top card is out of view", async () => {
  expect(header()).not.toContain("selected");
  await act(async () => h.see(false));
  expect(header()).toContain("5 GB selected");
  await act(async () => useDisk.getState().pick("build", false, [build("api", 2e9)]));
  expect(header()).toContain("3 GB selected");
  await act(async () => button("Clean up…")[0]!.click());
  expect(document.body.textContent).toContain("Free up 3 GB?");
  await act(async () => useDisk.setState({ checkedAt: null }));
  expect(header()).not.toContain("selected");
  await act(async () => useDisk.setState({ checkedAt: Date.now() }));
  await act(async () => h.see(true));
  expect(header()).not.toContain("selected");
});

it("asks about one row alone, and cleans only that", async () => {
  await act(async () => useDisk.getState().ask(build("api", 2e9)));
  expect(document.body.textContent).toContain("Free up 2 GB?");
  await act(async () => button("Free 2 GB")[0]!.click());
  expect(h.clean).toHaveBeenCalledWith("", [expect.objectContaining({ id: "build/api" })], false);
});
