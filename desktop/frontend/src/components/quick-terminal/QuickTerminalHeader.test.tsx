// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  project: null as { label: string; root: string } | null,
  folder: null as string | null,
  foreground: "",
  sent: [] as string[],
  events: [] as unknown[][],
  keep: vi.fn(async () => ({ project: "shop", folder: "/p/shop/web", replays: true })),
  hide: vi.fn(async () => {}),
}));

vi.mock("../../../bridge/commands", () => ({
  HideQuickTerminal: h.hide,
  KeepQuickTerminal: h.keep,
  QuickTerminalProject: async () => h.project,
  TerminalFolder: async () => h.folder,
  TerminalForegroundCommand: async () => h.foreground,
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsEmit: (...args: unknown[]) => h.events.push(args),
  EventsOn: () => () => {},
}));
vi.mock("../../terminal-io", async (original) => ({
  ...(await original<typeof import("../../terminal-io")>()),
  sendTerminalInput: async (_id: string, data: string) => void h.sent.push(data),
}));
vi.mock("../InteractivePane", () => ({ interactiveSessions: new Map(), disposeInteractivePaneSession: vi.fn() }));

import { applyTerminalCommandEvent, useTerminalCommands } from "../../store/terminalCommands";
import { QuickTerminalHeader } from "./QuickTerminalHeader";

const docs = { label: "docs-site", root: "/p/docs-site" };
let host: HTMLDivElement;
let root: Root;
const gone = vi.fn();

const draw = (shown = true) =>
  act(async () =>
    root.render(<QuickTerminalHeader label="Quick terminal" terminalId="q1" cwd="/p/shop" shown={shown} onGone={gone} />),
  );
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const prompt = (folder?: string) => act(() => applyTerminalCommandEvent({ id: "q1", code: 0, folder, at: 1 }));

beforeEach(() => {
  h.project = null;
  h.folder = null;
  h.foreground = "";
  h.sent.length = 0;
  h.events.length = 0;
  vi.clearAllMocks();
  useTerminalCommands.setState({ byId: {}, atPrompt: {}, folders: {} });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("offers the project open in lpm, and takes the shell there", async () => {
  h.project = docs;
  await draw();
  await prompt("/p/shop");
  await act(async () => button("Go to docs-site")!.click());
  expect(h.sent).toEqual(["\x15cd /p/docs-site\r"]);
  await prompt("/p/docs-site");
  expect(button("Go to docs-site")).toBeUndefined();
  expect(host.textContent).toContain("/p/docs-site");
});

it("offers nothing in the project's folder, or while a command runs", async () => {
  h.project = docs;
  await draw();
  await prompt("/p/docs-site/content");
  expect(button("Go to docs-site")).toBeUndefined();
  await prompt("/p/shop");
  expect(button("Go to docs-site")).toBeDefined();
  act(() => applyTerminalCommandEvent({ id: "q1", command: "npm run dev", at: 2 }));
  expect(button("Go to docs-site")).toBeUndefined();
});

it("follows a cd typed by hand", async () => {
  await draw();
  await prompt("/p/shop/apps/web");
  expect(host.textContent).toContain("/p/shop/apps/web");
});

it("asks about a shell that doesn't say, and reads the open project each time it drops down", async () => {
  h.foreground = "fish";
  h.folder = "/p/other";
  await draw();
  expect(host.textContent).toContain("/p/other");
  await draw(false);
  h.project = docs;
  await draw(true);
  await act(async () => button("Go to docs-site")!.click());
  expect(h.sent).toHaveLength(1);
  expect(host.textContent).toContain("/p/docs-site");
  expect(button("Go to docs-site")).toBeUndefined();
});

it("hands the shell to the main window as a tab", async () => {
  await draw();
  await act(async () => button("Keep as tab")!.click());
  expect(h.keep).toHaveBeenCalledWith("q1");
  expect(gone).toHaveBeenCalled();
  expect(h.events).toEqual([
    ["quick-terminal-kept", expect.objectContaining({ id: "q1", project: "shop", folder: "/p/shop/web", output: undefined })],
  ]);
});

it("keeps the shell here when it can't be handed over", async () => {
  h.keep.mockRejectedValueOnce("That terminal isn't running.");
  await draw();
  await act(async () => button("Keep as tab")!.click());
  expect(gone).not.toHaveBeenCalled();
  expect(h.events).toEqual([]);
});
