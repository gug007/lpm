// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { plainText } from "../notifications/toastText";
import type { ToastOptions } from "../notifications/types";
import type { HeldNews } from "../quietHoursOver";
import { newsOpened, useAgentNews } from "../store/agentNews";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  info: vi.fn<(title: string, options: ToastOptions) => void>(),
  focus: vi.fn(),
}));

vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    mocks.handlers.set(name, handler);
    return () => mocks.handlers.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { info: mocks.info } }));
vi.mock("../store/app", () => ({
  useAppStore: {
    getState: () => ({ projects: [{ name: "web" }, { name: "api" }], focusProjectTerminal: mocks.focus }),
  },
}));

import { useQuietHoursOver } from "./useQuietHoursOver";

let root: Root;
let shown: HTMLDivElement;

function Harness() {
  useQuietHoursOver();
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  shown = document.createElement("div");
  root = createRoot(shown);
  act(() => root.render(<Harness />));
});

afterEach(() => act(() => root.unmount()));

const over = (payload: unknown) => mocks.handlers.get("quiet-hours-over")!(payload);
const last = () => mocks.info.mock.lastCall![1];
const drawRows = () => {
  act(() => root.render(<>{last().content}</>));
  return [...shown.querySelectorAll<HTMLElement>(".toast-row")];
};

const NEWS: HeldNews[] = [
  { title: "Web · Codex", text: "Needs your approval", project: "web", pane: "%2", value: "Waiting" },
  { title: "Api · Fix", text: "Stopped with an error after 2m 3s", project: "api", value: "Error" },
  { title: "CI failed", text: "main" },
  { title: "Old · Claude Code", text: "Finished", project: "gone", pane: "%9", value: "Done" },
];

it("lists what quiet hours held until it's closed, each agent a way to its tab", () => {
  over({ title: "4 notifications from quiet hours", lines: ["…"], items: NEWS });
  expect(mocks.info.mock.lastCall![0]).toBe("4 notifications from quiet hours");
  expect(last().duration).toBe(Infinity);

  const rows = drawRows();
  expect(rows.map((row) => row.textContent)).toEqual([
    "Web · CodexNeeds your approval",
    "Api · FixStopped with an error after 2m 3s",
    "CI failedmain",
  ]);
  expect(rows.map((row) => row.tagName)).toEqual(["BUTTON", "BUTTON", "DIV"]);
  rows[0].click();
  expect(mocks.focus).toHaveBeenLastCalledWith("web", "%2");
  expect(newsOpened(useAgentNews.getState(), "%2")).toBe(true);
  rows[1].click();
  expect(mocks.focus).toHaveBeenLastCalledWith("api", "");
});

it("shows the rest in the same alert", () => {
  over({ title: "4 notifications from quiet hours", items: NEWS });
  const { id, cancel } = last();
  expect(cancel).toMatchObject({ label: "Show 1 more", staysOpen: true });
  cancel!.onClick();
  expect(last().id).toBe(id);
  expect(last().cancel).toBeUndefined();
  const rows = drawRows();
  expect(rows).toHaveLength(4);
  expect(rows[3].tagName).toBe("DIV");
});

it("shows one thing as it would have then, with the way to its tab", () => {
  over({ title: "Web · Codex", lines: ["Finished in 4m.", "All tests pass."], items: [NEWS[0]] });
  expect((last().description as []).map(plainText)).toEqual(["Finished in 4m.", "All tests pass."]);
  expect(last().action?.label).toBe("Open tab");
  over({ title: "CI failed", lines: ["main"], items: [NEWS[2]] });
  expect(last().action).toBeUndefined();
});

it("says nothing without a title", () => {
  over({});
  expect(mocks.info).not.toHaveBeenCalled();
});
