// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ answer: vi.fn(), projects: [] as unknown[] }));

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select({ projects: mocks.projects }),
}));
vi.mock("../hooks/useClaudeAccountsOf", () => ({
  useKnownClaudeAccountsOf: () => ({
    accounts: [
      { id: "work", label: "Work" },
      { id: "side", label: "Personal" },
    ],
    statuses: {},
    pool: null,
  }),
}));
vi.mock("../store/claudeAccountPick", async (original) => ({
  ...(await original<typeof import("../store/claudeAccountPick")>()),
  answerTabAccountQuestion: mocks.answer,
}));

import { useTabAccountQuestion, type ProjectTabsOnAccount } from "../store/claudeAccountPick";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { useTerminalTitles } from "../store/terminalTitles";
import { ClaudeTabAccountQuestion } from "./ClaudeTabAccountQuestion";

const STOREFRONT: ProjectTabsOnAccount = {
  projectName: "storefront",
  tabs: [
    { id: "t1", from: "work" },
    { id: "t2", from: "work" },
    { id: "t3", from: "side" },
  ],
  selected: "t1",
};

let host: HTMLDivElement;
let root: Root;

const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
const rows = () => [...document.querySelectorAll("label")];
const box = (title: string) =>
  rows().find((r) => r.textContent?.includes(title))?.querySelector("input") as HTMLInputElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  vi.clearAllMocks();
  mocks.projects = [{ name: "storefront" }, { name: "api" }];
  useTerminalTitles.setState({
    byProject: { storefront: { t1: "Fix checkout rounding", t2: "Plan five features", t3: "Write release notes" } },
  });
  useProjectClaudeTabs.setState({
    byProject: { storefront: { ids: ["t1", "t2", "t3"], selected: "t1", working: ["t1"], waiting: [] } },
  });
  useTabAccountQuestion.setState({
    question: {
      projectNames: ["storefront"],
      choice: { kind: "pin", id: "side" },
      account: "side",
      asked: [STOREFRONT],
    },
  });
  act(() => root.render(<ClaudeTabAccountQuestion />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useTabAccountQuestion.setState({ question: null });
});

describe("ClaudeTabAccountQuestion", () => {
  it("lists every Claude tab with its account, the selected one ticked", () => {
    expect(document.body.textContent).toContain("Move open tabs to Personal?");
    expect(rows().map((r) => r.textContent)).toEqual([
      "Fix checkout roundingSelectedWork · working",
      "Plan five featuresWork · idle",
      "Write release notesAlready on Personal",
    ]);
    expect(box("Fix checkout rounding").checked).toBe(true);
    expect(box("Plan five features").checked).toBe(false);
    expect(box("Write release notes").disabled).toBe(true);
    expect(document.body.textContent).toContain("has its turn interrupted");
    expect(button("Move 1 tab").disabled).toBe(false);
  });

  it("moves the ticked tabs", () => {
    act(() => box("Plan five features").click());
    act(() => button("Move 2 tabs").click());
    expect(mocks.answer).toHaveBeenCalledWith(["t1", "t2"]);
  });

  // Its question was called idle, and Claude stayed stopped on the new account.
  it("says what happens to a tab that waits for an answer", () => {
    act(() =>
      useProjectClaudeTabs.setState({
        byProject: { storefront: { ids: ["t1", "t2", "t3"], selected: "t1", working: [], waiting: ["t2"] } },
      }),
    );
    expect(rows()[1].textContent).toBe("Plan five featuresWork · waiting for your answer");
    expect(document.body.textContent).not.toContain("has its question closed");
    act(() => box("Plan five features").click());
    expect(document.body.textContent).toContain(
      "A tab waiting for your answer has its question closed, then picks up on Personal, where Claude can ask again.",
    );
    expect(document.body.textContent).not.toContain("has its turn interrupted");
  });

  it("holds back Move with nothing ticked, but not New sessions only", () => {
    act(() => box("Fix checkout rounding").click());
    expect(button("Move tabs").disabled).toBe(true);
    expect(document.body.textContent).not.toContain("has its turn interrupted");
    act(() => button("New sessions only").click());
    expect(mocks.answer).toHaveBeenCalledWith([]);
  });

  it("tells tabs with the same name apart by their place in the strip", () => {
    act(() =>
      useTerminalTitles.setState({ byProject: { storefront: { t0: "zsh", t1: "Claude", t2: "Claude", t3: "Notes" } } }),
    );
    expect(rows().map((r) => r.querySelector("span")?.textContent)).toEqual([
      "Claude · tab 2",
      "Claude · tab 3",
      "Notes",
    ]);
  });

  it("closes on Cancel without changing anything", () => {
    act(() => button("Cancel").click());
    expect(useTabAccountQuestion.getState().question).toBeNull();
    expect(mocks.answer).not.toHaveBeenCalled();
  });

  it("groups the tabs of several projects, and ticks them all at once", () => {
    act(() =>
      useTabAccountQuestion.setState({
        question: {
          projectNames: ["storefront", "api", "docs"],
          choice: { kind: "pin", id: "side" },
          account: "side",
          asked: [STOREFRONT, { projectName: "api", tabs: [{ id: "t4", from: null }], selected: null }],
        },
      }),
    );
    const text = document.body.textContent;
    expect(text).toContain("New Claude sessions in 3 projects will start on Personal.");
    expect(text).toContain("storefrontFix checkout rounding");
    expect(text).toContain("apiClaudeAnother account · idle");
    act(() => button("Select all").click());
    act(() => button("Move 3 tabs").click());
    expect(mocks.answer).toHaveBeenCalledWith(["t1", "t2", "t4"]);
    act(() => button("Select none").click());
    expect(button("Move tabs").disabled).toBe(true);
  });

  it("names the copies that follow the project, and heads their tabs", () => {
    mocks.projects = [{ name: "storefront" }, { name: "storefront-1", parentName: "storefront" }];
    act(() =>
      useTabAccountQuestion.setState((s) => ({
        question: {
          ...s.question!,
          asked: [{ projectName: "storefront-1", tabs: [{ id: "t5", from: "work" }], selected: "t5" }],
        },
      })),
    );
    const text = document.body.textContent;
    expect(text).toContain("New Claude sessions in storefront and 1 copy that follows it will start on Personal.");
    expect(text).toContain("storefront-1Claude");
    act(() => button("Move 1 tab").click());
    expect(mocks.answer).toHaveBeenCalledWith(["t5"]);
  });

  it("asks only about moving after lpm switched itself, the idle tabs ticked", () => {
    act(() =>
      useTabAccountQuestion.setState({
        question: {
          projectNames: ["storefront"],
          choice: null,
          account: "side",
          asked: [{ ...STOREFRONT, tabs: STOREFRONT.tabs.slice(0, 2) }],
        },
      }),
    );
    expect(document.body.textContent).toContain("New Claude sessions already start on Personal.");
    expect(document.body.textContent).toContain("storefront");
    expect(box("Fix checkout rounding").checked).toBe(false);
    expect(box("Plan five features").checked).toBe(true);
    expect(button("New sessions only")).toBeUndefined();
    act(() => button("Move 1 tab").click());
    expect(mocks.answer).toHaveBeenCalledWith(["t2"]);
  });
  describe("with a copy that isn't open", () => {
    const COPY: ProjectTabsOnAccount = {
      projectName: "storefront-1",
      tabs: [
        { id: "s1", from: "work", closed: true },
        { id: "k1", from: "work" },
      ],
      selected: "k1",
      names: { s1: "Invoice totals", k1: "Search filters" },
    };
    const ask = (asked: ProjectTabsOnAccount[], choice: object | null = { kind: "pin", id: "side" }) =>
      act(() => useTabAccountQuestion.setState((s) => ({ question: { ...s.question!, choice: choice as never, asked } })));

    beforeEach(() => {
      mocks.projects = [
        { name: "storefront" },
        { name: "storefront-1", parentName: "storefront", statusEntries: [{ key: "claude_code_x", value: "Running", paneID: "k1" }] },
      ];
    });

    it("lists its tabs by their saved names, the one not running never ticked by itself", () => {
      ask([STOREFRONT, COPY]);
      expect(document.body.textContent).toContain("Move tabs to Personal?");
      expect(rows().slice(3).map((r) => r.textContent)).toEqual([
        "Invoice totalsWork · not running",
        "Search filtersSelectedWork · working",
      ]);
      expect(box("Invoice totals").checked).toBe(false);
      expect(box("Search filters").checked).toBe(true);
      expect(document.body.textContent).not.toContain("opens on Personal");

      act(() => box("Invoice totals").click());
      expect(document.body.textContent).toContain(
        "A tab that isn't running opens on Personal with its project. Claude may ask to copy the conversation first.",
      );
      act(() => button("Move 3 tabs").click());
      expect(mocks.answer).toHaveBeenCalledWith(["t1", "k1", "s1"]);
    });

    it("leaves it unticked after lpm switched itself too", () => {
      ask([COPY], null);
      expect(box("Invoice totals").checked).toBe(false);
      expect(box("Search filters").checked).toBe(false);
    });

    it("lists a copy with its own account, saying so, with nothing ticked in it", () => {
      ask([STOREFRONT, { ...COPY, own: true }]);
      expect(document.body.textContent).toContain("storefront-1 · keeps its own account setting for new sessions");
      expect(box("Search filters").checked).toBe(false);
      expect(button("Move 1 tab")).toBeDefined();
    });
  });
});
