// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../types";

const MB = 1024 * 1024;
const backend = vi.hoisted(() => ({ freed: [] as string[], onFree: (_: string) => {}, inUse: {} as Record<string, string> }));
vi.mock("../../bridge/commands", () => ({
  CopySpace: async (name: string) => ({
    bytes: 900 * MB,
    freeable: [{ path: "node_modules", bytes: 700 * MB }],
    running: false,
    inUse: backend.inUse[name] ?? null,
  }),
  FreeCopySpace: async (name: string) => {
    backend.freed.push(name);
    backend.onFree(name);
    return 700 * MB;
  },
}));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast: toasts }));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] as ProjectInfo[] })) };
});

import { useAppStore } from "../store/app";
import { useCopySpaceStore } from "../store/copySpace";
import { CopySpaceDialog } from "./CopySpaceDialog";
import { CopySpaceMenuItem } from "./CopySpaceMenuItem";

const copy = (name: string, more: Partial<ProjectInfo> = {}) => ({ name, parentName: "app", ...more }) as ProjectInfo;
const working = { statusEntries: [{ key: "claude", value: "Running" }] } as Partial<ProjectInfo>;
const setProjects = (...copies: ProjectInfo[]) =>
  useAppStore.setState({ projects: [{ name: "app" } as ProjectInfo, ...copies] } as never);

let container: HTMLDivElement;
let root: Root;

const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const ticked = () => boxes().map((box) => box.checked);
const button = (start: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(start)) as HTMLButtonElement;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

async function openFrom(name: string) {
  await act(async () => root.render(<CopySpaceMenuItem projectName={name} onClose={() => {}} />));
  act(() => button("Free space…").click());
  await act(async () => root.render(<CopySpaceDialog />));
  await settle();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  backend.freed = [];
  backend.onFree = () => {};
  backend.inUse = {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  setProjects(copy("a"), copy("b"), copy("c", { running: true }));
});

afterEach(() => {
  act(() => {
    useCopySpaceStore.getState().close();
    root.unmount();
  });
  container.remove();
});

it("ticks only the copy it was opened from", async () => {
  await openFrom("b");
  expect(ticked()).toEqual([false, true, false]);
  act(() => button("Free 700 MB in 1 copy").click());
  await settle();
  expect(backend.freed).toEqual(["b"]);
  expect(toasts.success).toHaveBeenCalled();
});

it("ticks every idle copy when opened from the original, and lets one be left out", async () => {
  await openFrom("app");
  expect(ticked()).toEqual([true, true, false]);
  expect(boxes()[2].disabled).toBe(true);
  act(() => boxes()[0].click());
  expect(button("Free 700 MB in 1 copy").disabled).toBe(false);
  act(() => boxes()[1].click());
  expect(button("Tick copies to free").disabled).toBe(true);
});

it("unticks a copy that gets busy while it's open, and keeps it so", async () => {
  await openFrom("app");
  await act(async () => setProjects(copy("a", working), copy("b"), copy("c")));
  expect(ticked()).toEqual([false, true, false]);
  expect(boxes()[0].disabled).toBe(true);
  await act(async () => setProjects(copy("a"), copy("b"), copy("c")));
  expect(ticked()).toEqual([false, true, false]);
  expect(boxes()[0].disabled).toBe(false);
});

it("unticks a copy something else is using, and says what", async () => {
  backend.inUse = { a: "node is running." };
  await openFrom("app");
  expect(ticked()).toEqual([false, true, false]);
  expect(boxes()[0].disabled).toBe(true);
  expect(document.body.textContent).toContain("node is running.");
  act(() => button("Free 700 MB in 1 copy").click());
  await settle();
  expect(backend.freed).toEqual(["b"]);
});

it("leaves alone a copy that starts while the ones before it are freed", async () => {
  backend.onFree = () => setProjects(copy("a"), copy("b", { running: true }), copy("c"));
  await openFrom("app");
  act(() => button("Free 1.4 GB in 2 copies").click());
  await settle();
  expect(backend.freed).toEqual(["a"]);
  expect(toasts.error.mock.calls[0][1].description).toContain("b is in use now");
});
