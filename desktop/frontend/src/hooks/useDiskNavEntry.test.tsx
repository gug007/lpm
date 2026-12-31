// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ say: (_: unknown) => {}, low: vi.fn() }));
vi.mock("../../bridge/commands", () => ({ DiskLow: h.low }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_: string, handler: (free: unknown) => void) => {
    h.say = handler;
    return () => {};
  },
}));
vi.mock("../store/app", () => ({ useAppStore: (pick: (s: { view: string }) => unknown) => pick({ view: "projects" }) }));
vi.mock("../openMainView", () => ({ openMainView: vi.fn() }));

import type { SidebarNavEntry } from "../components/SidebarNavRow";
import { useDiskNavEntry } from "./useDiskNavEntry";

let entry: SidebarNavEntry;
let root: Root;
let container: HTMLElement;

function Row() {
  entry = useDiskNavEntry();
  return <>{entry.trailing}</>;
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  h.low.mockResolvedValue(14.2e9);
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => root.render(<Row />));
});
afterEach(() => act(() => root.unmount()));

it("says what is free while the disk is low, on the row and on More", () => {
  expect(container.textContent).toBe("14.2 GB free");
  expect(entry.menuSignal).toBe("needs-you");
  expect(entry.menuHints).toEqual(["only 14.2 GB free on the disk"]);
});

it("goes back to a plain row once there is room", () => {
  act(() => h.say(13e9));
  expect(container.textContent).toBe("13 GB free");
  act(() => h.say(null));
  expect(container.textContent).toBe("");
  expect(entry.menuSignal).toBeUndefined();
});
