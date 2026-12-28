import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({ LoadTerminals: vi.fn(), SaveTerminals: vi.fn(async () => {}) }));

import { closedSessions, subscribeClosedSessions } from "./closedSessions";
import { makeTerminal } from "./paneTree";
import { pendingClosesForProject, registerPendingClose, takePendingClose } from "./pendingClose";
import { TERMINAL_HISTORY_CAP, updateProjectTerminalsCache } from "./terminals";

const hold = (id: string, projectName = "web") =>
  registerPendingClose({
    tab: makeTerminal(id, id, { resumeCmd: `claude --resume ${id}` }),
    paneId: "p",
    tabIdx: 0,
    projectName,
    toastId: id,
    finalized: false,
    undo: () => {},
  });
const labels = () => closedSessions("web").map((entry) => entry.label);
const saved = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ label: `s${i}`, resumeCmd: `claude --resume s${i}`, closedAt: 100 - i }));

beforeEach(() => {
  for (const { tab } of pendingClosesForProject("web")) takePendingClose(tab.id);
  updateProjectTerminalsCache("web", { detailView: "terminal", history: saved(2) });
});

it("lists the tabs Undo still holds first, the last one closed on top", () => {
  hold("a");
  hold("b");
  hold("elsewhere", "api");
  expect(labels()).toEqual(["b", "a", "s0", "s1"]);
  takePendingClose("b");
  expect(labels()).toEqual(["a", "s0", "s1"]);
  takePendingClose("elsewhere");
});

it("keeps to the cap, and has the oldest one back after Undo", () => {
  const history = saved(TERMINAL_HISTORY_CAP);
  updateProjectTerminalsCache("web", { detailView: "terminal", history });
  hold("a");
  expect(labels()).toEqual(["a", ...history.slice(0, -1).map((entry) => entry.label)]);
  takePendingClose("a");
  expect(closedSessions("web")).toBe(history);
});

it("gives the same list while nothing changed, an empty one too", () => {
  updateProjectTerminalsCache("web", { detailView: "terminal" });
  expect(closedSessions("web")).toEqual([]);
  expect(closedSessions("web")).toBe(closedSessions("web"));
});

it("tells of a close being held, let go and filed", () => {
  const heard: string[][] = [];
  const off = subscribeClosedSessions(() => heard.push(labels()));
  hold("a");
  takePendingClose("a");
  updateProjectTerminalsCache("web", { detailView: "terminal", history: saved(1) });
  off();
  hold("b");
  expect(heard).toEqual([["a", "s0", "s1"], ["s0", "s1"], ["s0"]]);
});
