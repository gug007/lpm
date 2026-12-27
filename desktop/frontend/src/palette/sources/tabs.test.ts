import { describe, expect, it, vi } from "vitest";
import type { AgentProblem } from "../../store/agentProblems";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo, StatusEntry } from "../../types";
import { flatRows, searchPalette } from "../search";
import { tabItems } from "./tabs";

const NOW = 1_800_000_000_000;
const MIN = 60_000;

const entry = (paneID: string, value: string, over: Partial<StatusEntry> = {}): StatusEntry =>
  ({ key: `claude_code_${paneID}`, value, priority: 0, timestamp: NOW, paneID, ...over }) as StatusEntry;
const tab = (id: string, label: string): TerminalTargetInfo => ({ id, label }) as TerminalTargetInfo;

function items(
  entries: StatusEntry[],
  tabs: TerminalTargetInfo[],
  over: { current?: string; problems?: Record<string, AgentProblem> } = {},
) {
  const app = { name: "app", root: "/code/app", statusEntries: entries } as unknown as ProjectInfo;
  return tabItems(
    {
      projects: [app],
      targets: { app: tabs },
      titles: {},
      global: { key: "terminals", entries: [] },
      now: NOW,
      ...over,
    },
    { reveal: vi.fn(), openProject: vi.fn() },
  );
}
const titles = (list: ReturnType<typeof items>, query = "") =>
  flatRows(searchPalette(list, query, "all")).map((r) => r.item.title);
const said = (list: ReturnType<typeof items>) => list.map((i) => [i.title, i.status, i.tone]);

describe("what a tab's agent is doing", () => {
  it("is said in the sidebar's words, with its time", () => {
    const list = items(
      [
        entry("a", "Waiting", { timestamp: NOW - 8 * MIN }),
        entry("b", "Error", { timestamp: NOW - 2 * MIN }),
        entry("c", "Running", { turnStart: NOW - 4 * MIN }),
        entry("d", "Running", { turnStart: NOW - 9 * MIN, pausedAt: NOW - 3 * MIN, shells: ["npm test", "npm run dev"] }),
      ],
      [tab("a", "Asks"), tab("b", "Broke"), tab("c", "Works"), tab("d", "Rests"), tab("e", "Shell")],
    );
    expect(said(list)).toEqual([
      ["Asks", "Needs you · 8m", "amber"],
      ["Broke", expect.stringMatching(/^Problem/), "red"],
      ["Works", "Working · 4m", "green"],
      ["Rests", "Paused · 2 shells", "violet"],
      ["Shell", undefined, undefined],
    ]);
  });

  it("is a limit, not a problem, once its plan is what stopped it", () => {
    const limit = { headline: "Claude hit its 5-hour limit", resetsAt: NOW + 80 * MIN };
    const stopped = [entry("a", "Error")];
    expect(said(items(stopped, [tab("a", "Docs")], { problems: { a: { limit } } }))).toEqual([
      ["Docs", "Limit · 1h 20m", "amber"],
    ]);
    const over = { a: { limit: { ...limit, resetsAt: NOW - MIN } } };
    expect(said(items(stopped, [tab("a", "Docs")], { problems: over }))).toEqual([["Docs", "Can go on", "green"]]);
  });

  it("puts the longest wait first of those that need you", () => {
    const list = items(
      [
        entry("new", "Waiting", { timestamp: NOW - MIN }),
        entry("old", "Waiting", { timestamp: NOW - 300 * MIN }),
        entry("busy", "Running", { turnStart: NOW - 600 * MIN }),
      ],
      [tab("busy", "Busy"), tab("new", "New"), tab("old", "Old")],
    );
    expect(titles(list)).toEqual(["Old", "New", "Busy"]);
  });
});

describe("the tab on screen", () => {
  const entries = [
    entry("here", "Waiting", { timestamp: NOW - 90 * MIN }),
    entry("next", "Waiting", { timestamp: NOW - MIN }),
    entry("ready", "Done"),
  ];
  const list = items(entries, [tab("here", "Invoice docs"), tab("next", "Fix checkout"), tab("ready", "Tidy up")], {
    current: "here",
  });

  it("comes last and says so, its dot keeping its color", () => {
    expect(titles(list)).toEqual(["Fix checkout", "Tidy up", "Invoice docs"]);
    expect(list[0]).toMatchObject({ status: "This tab", statusTone: "muted", tone: "amber" });
  });

  it("is still found by its name and by its state", () => {
    expect(titles(list, "invoice")).toEqual(["Invoice docs"]);
    expect(titles(list, "needs you")).toEqual(["Fix checkout", "Invoice docs"]);
  });
});
