// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  change: vi.fn(),
  state: vi.fn(),
  screens: {} as Record<string, string>,
  switched: {} as Record<string, Record<string, { value: string; at: number }>>,
  projects: [] as unknown[],
}));

vi.mock("../../bridge/commands", () => ({ ClaudeSessionState: mocks.state }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../agentModelCatalogLoad", () => ({ loadAgentModels: () => {}, machineOf: () => "" }));
vi.mock("../store/claudeLevelSet", () => ({ claudeSwitched: (id: string, half: string) => mocks.switched[id]?.[half] }));
vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select({ projects: mocks.projects }),
}));
vi.mock("../changeSessions", async (original) => ({
  ...(await original<typeof import("../changeSessions")>()),
  changeSessions: mocks.change,
}));
vi.mock("./InteractivePane", () => ({ captureInteractivePaneLog: (id: string) => mocks.screens[id] ?? "" }));
vi.mock("../conversation/heldFromAgent", () => ({}));
vi.mock("../conversation/heldFromPanel", () => ({}));
vi.mock("../hooks/claudeModelSwitch", () => ({}));
vi.mock("../store/terminalTargets", () => ({
  terminalTarget: (id: string) => ({ chat: { provider: "claude", sessionId: `s-${id}` } }),
}));

import { setAgentModelPick, useAgentModelPicks } from "../store/agentModelPicks";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { useSessionModelQuestion } from "../store/sessionModelQuestion";
import { useTerminalTitles } from "../store/terminalTitles";
import { SessionModelDialog } from "./SessionModelDialog";

let host: HTMLDivElement;
let root: Root;

const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
const labels = () => [...document.querySelectorAll("label")];
const rows = () => labels().filter((l) => /working|idle/.test(l.textContent!));
const project = (name: string) => labels().find((l) => l.textContent === name)!.querySelector("input")!;
const click = (el: Element) => act(() => (el as HTMLElement).click());

const NAMES = ["storefront", "storefront-a"];
const ASKED = [
  { projectName: "storefront", ids: ["t1", "t2"] },
  { projectName: "storefront-a", ids: ["t3"] },
];
const state = (model: string, effort: string, at = 1) => ({ model: `claude-${model}-5-6`, effort, at, modelAt: at });
const RULE = "─".repeat(40);
const pane = (level: string, ultracode = false) =>
  [level && `  ⎿  Set effort level to ${level}`, `${RULE}${ultracode ? " ultracode ─" : ""}`, "❯ ", RULE].join("\n");
/** Opens the window over sessions whose panes show these. */
async function open(...panes: string[]) {
  mocks.screens = Object.fromEntries(panes.map((text, i) => [`t${i + 1}`, text]));
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(<SessionModelDialog projectNames={NAMES} asked={ASKED} />));
}
const checked = (level: string) => document.getElementById(`session-effort-${level}`)!.getAttribute("aria-checked") === "true";
const sent = () => mocks.change.mock.calls[0][1];

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  vi.clearAllMocks();
  mocks.state.mockResolvedValue(null);
  mocks.switched = {};
  useAgentModelPicks.setState({ byTerminal: {}, effortAt: {}, modelAt: {} });
  mocks.screens = { t1: `✳ Opus 5.6\n${pane("medium")}` };
  mocks.projects = [{ name: "storefront" }, { name: "storefront-a", parentName: "storefront", label: "checkout" }];
  useTerminalTitles.setState({
    byProject: { storefront: { t1: "Fix rounding", t2: "Release notes" }, "storefront-a": { t3: "Refunds" } },
  });
  useProjectClaudeTabs.setState({
    byProject: {
      storefront: { ids: ["t1", "t2"], selected: "t1", working: ["t1"], waiting: [] },
      "storefront-a": { ids: ["t3"], selected: "t3", working: [], waiting: [] },
    },
  });
  useSessionModelQuestion.setState({ asked: { projectNames: NAMES, sessions: ASKED } });
  await act(async () => root.render(<SessionModelDialog projectNames={NAMES} asked={ASKED} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useSessionModelQuestion.setState({ asked: null });
});

describe("SessionModelDialog", () => {
  it("lists every session under its project with what it runs, all ticked", () => {
    expect(rows().map((r) => r.querySelector("input")?.checked)).toEqual([true, true, true]);
    expect(rows()[0].textContent).toMatch(/Fix rounding.*Opus.*Medium.*working/);
    expect(rows()[1].textContent).toMatch(/Release notes.*idle/);
  });

  it("waits for something to change, then changes the ticked sessions only", () => {
    expect(button("Change 3 sessions").disabled).toBe(true);
    click(rows()[1].querySelector("input")!);
    click(document.getElementById("session-effort-high")!);
    click(button("Change 2 sessions"));
    expect(mocks.change).toHaveBeenCalledWith(
      [
        { projectName: "storefront", id: "t1" },
        { projectName: "storefront-a", id: "t3" },
      ],
      { kind: "pick", pick: { model: "", effort: "high" }, ultracode: "" },
    );
    expect(useSessionModelQuestion.getState().asked).toBeNull();
  });

  describe("what the sessions run now", () => {
    it("shows the level they share as picked, and nothing to change", async () => {
      await open(pane("medium"), pane("medium"), pane("medium"));
      expect([checked("medium"), checked("high")]).toEqual([true, false]);
      expect(button("Change 3 sessions").disabled).toBe(true);
    });

    it("picks no level when they differ, and says so", async () => {
      await open(pane("medium"), pane("high"), pane("high"));
      expect([checked("medium"), checked("high")]).toEqual([false, false]);
      expect(document.body.textContent).toContain("Pick a level for sessions on different levels");
    });

    it("follows the ticks", async () => {
      await open(pane("medium"), pane("high"), pane("high"));
      click(rows()[0].querySelector("input")!);
      expect(checked("high")).toBe(true);
    });

    it("marks the model they share", async () => {
      mocks.state.mockResolvedValue({ model: "claude-opus-5-6", effort: "high", at: 1, modelAt: 1 });
      await open("", "", "");
      expect(document.getElementById("session-model-opus")!.textContent).toContain("Running");
      expect(document.getElementById("session-model-fable")!.textContent).not.toContain("Running");
    });

    // A resumed session prints its old conversation over the level it was
    // started with.
    it("believes the session over what its pane still says", async () => {
      mocks.state.mockResolvedValue({ model: "claude-opus-5-6", effort: "high", at: 1, modelAt: 1 });
      await open(pane("medium"), pane("medium"), pane("medium"));
      expect(rows()[0].textContent).toMatch(/Opus · High/);
      expect(checked("high")).toBe(true);
    });

    it("believes a switch lpm made since the session last spoke", async () => {
      mocks.state.mockResolvedValue({ model: "claude-opus-5-6", effort: "high", at: 1, modelAt: 1 });
      mocks.switched = { t1: { effort: { value: "low", at: 2 } } };
      await open("", "", "");
      expect(rows()[0].textContent).toMatch(/Opus · Low/);
      expect(rows()[1].textContent).toMatch(/Opus · High/);
    });

    it("keeps an old switch of the model from outliving a new one of the level", async () => {
      mocks.state.mockResolvedValue(state("sonnet", "medium", 5));
      mocks.switched = { t1: { model: { value: "opus", at: 2 }, effort: { value: "high", at: 9 } } };
      await open("", "", "");
      expect(rows()[0].textContent).toMatch(/Sonnet · High/);
    });

    it("takes the composer's word for a level typed in the terminal", async () => {
      mocks.state.mockResolvedValue(state("opus", "high", 1000));
      setAgentModelPick("t1", { model: "opus", effort: "low" }, 60_000);
      setAgentModelPick("t2", { model: "opus", effort: "medium" }, 1300);
      await open("", "", "");
      expect(rows()[0].textContent).toMatch(/Opus · Low/);
      expect(rows()[1].textContent).toMatch(/Opus · High/);
    });

    it("sends the level it shows when that is picked again", async () => {
      await open(pane("high"), pane("high"), pane("high"));
      click(document.getElementById("session-effort-high")!);
      click(document.getElementById("session-effort-high")!);
      click(button("Change 3 sessions"));
      expect(sent().pick.effort).toBe("high");
    });

    it("doesn't call an unknown level a different one", async () => {
      await open(pane("high"), pane(""), pane("high"));
      expect(document.body.textContent).toContain("Pick a level for every ticked session");
    });
  });

  describe("Ultracode", () => {
    const row = () => document.getElementById("session-effort-ultracode")!;

    it("shows on beside the level it runs at", async () => {
      await open(pane("medium", true), pane("medium", true), pane("medium", true));
      expect([checked("ultracode"), checked("medium")]).toEqual([true, true]);
      expect(rows()[0].textContent).toContain("Medium · Ultracode");
    });

    it("keeps a picked level when it is switched, and the other way round", async () => {
      await open(pane("high"), pane("high"), pane("high"));
      click(document.getElementById("session-effort-medium")!);
      click(row());
      expect([checked("ultracode"), checked("medium")]).toEqual([true, true]);
      click(document.getElementById("session-effort-low")!);
      expect([checked("ultracode"), checked("low")]).toEqual([true, true]);
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "", effort: "low" }, ultracode: "ultracode" });
    });

    it("turns off in every session, leaving the level alone", async () => {
      await open(pane("medium", true), pane("medium", true), pane("medium", true));
      click(row());
      expect(row().textContent).toContain("Turns off in every ticked session");
      expect(checked("medium")).toBe(true);
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "", effort: "" }, ultracode: "ultracode off" });
    });

    it("turns off with a new level picked", async () => {
      await open(pane("medium", true), pane("medium", true), pane("medium", true));
      click(document.getElementById("session-effort-high")!);
      expect(checked("ultracode")).toBe(true);
      click(row());
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "", effort: "high" }, ultracode: "ultracode off" });
    });

    it("says in how many it is on, and can go either way from there", async () => {
      await open(pane("high"), pane("high", true), pane("high"));
      expect(checked("ultracode")).toBe(false);
      expect(row().textContent).toContain("On in 1 of 3 ticked sessions");
      click(row());
      expect(row().textContent).toContain("Turns on in every ticked session");
      click(row());
      expect(row().textContent).toContain("Turns off in every ticked session");
      click(button("Change 3 sessions"));
      expect(sent().ultracode).toBe("ultracode off");
    });

    it("goes back to changing nothing when switched there and back", async () => {
      await open(pane("high"), pane("high"), pane("high"));
      click(row());
      expect(document.body.textContent).not.toContain("this session only");
      click(row());
      expect(button("Change 3 sessions").disabled).toBe(true);
    });

    it("is dropped for a model that has none", async () => {
      await open(pane("high"), pane("high"), pane("high"));
      click(row());
      click(document.getElementById("session-model-haiku")!);
      expect(row().textContent).toContain("Not available on Haiku");
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "haiku", effort: "" }, ultracode: "" });
    });

    it("isn't shown on for a picked model that has none", async () => {
      await open(pane("high", true), pane("high", true), pane("high", true));
      click(document.getElementById("session-model-haiku")!);
      expect((row() as HTMLButtonElement).disabled).toBe(true);
      expect(checked("ultracode")).toBe(false);
      expect(row().textContent).toContain("Not available on Haiku");
    });

    it("doesn't send Off along with a model that has none", async () => {
      await open(pane("high", true), pane("high", true), pane("high", true));
      click(row());
      click(document.getElementById("session-model-haiku")!);
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "haiku", effort: "" }, ultracode: "" });
    });

    it("comes back with a model that has it", async () => {
      await open(pane("high"), pane("high"), pane("high"));
      click(row());
      click(document.getElementById("session-model-haiku")!);
      click(document.getElementById("session-model-opus")!);
      expect(checked("ultracode")).toBe(true);
    });

    it("isn't offered to sessions that all run a model without it", async () => {
      mocks.state.mockResolvedValue(state("haiku", "high"));
      await open("", "", "");
      expect((row() as HTMLButtonElement).disabled).toBe(true);
      expect(row().textContent).toContain("Not available on Haiku");
    });
  });

  describe("Ultracode with one session on Haiku", () => {
    const row = () => document.getElementById("session-effort-ultracode") as HTMLButtonElement;
    const haikuThird = () =>
      mocks.state.mockImplementation(async (_: string, id: string) => state(id === "s-t3" ? "haiku" : "opus", "high"));

    it("isn't turned on until that session is unticked", async () => {
      haikuThird();
      await open("", "", "");
      expect(row().disabled).toBe(true);
      expect(row().textContent).toContain("Not available on Haiku");
      click(rows()[2].querySelector("input")!);
      click(row());
      click(rows()[2].querySelector("input")!);
      expect(checked("ultracode")).toBe(false);
      click(document.getElementById("session-effort-low")!);
      click(button("Change 3 sessions"));
      expect(sent()).toEqual({ kind: "pick", pick: { model: "", effort: "low" }, ultracode: "" });
    });

    it("can still be turned off everywhere", async () => {
      haikuThird();
      await open(pane("high", true), pane("high", true), pane("high"));
      expect(row().textContent).toContain("On in 2 of 3 ticked sessions");
      click(row());
      expect(row().textContent).toContain("Turns off in every ticked session");
      click(row());
      expect(button("Change 3 sessions").disabled).toBe(true);
      click(row());
      click(button("Change 3 sessions"));
      expect(sent().ultracode).toBe("ultracode off");
    });
  });

  it("counts the copies whose sessions it can't list", () => {
    expect(document.body.textContent).not.toContain("Not listed");
    act(() => root.render(<SessionModelDialog projectNames={[...NAMES, "storefront-b"]} asked={ASKED} />));
    expect(document.body.textContent).toContain("Not listed: 1 project not open in this window.");
  });

  it("keeps its size on the Command tab, with the menu out of reach", () => {
    click(button("Command"));
    const menu = document.getElementById("session-effort-high")!;
    expect(menu.closest(".invisible")).not.toBeNull();
    expect(document.querySelector('input[aria-label="Command"]')!.closest(".invisible")).toBeNull();
  });

  it("ticks and unticks all the sessions of a project by its name", () => {
    expect([project("storefront").checked, project("checkout").checked]).toEqual([true, true]);
    click(rows()[0].querySelector("input")!);
    expect([project("storefront").checked, project("storefront").indeterminate]).toEqual([false, true]);
    click(project("storefront"));
    expect(document.body.textContent).toContain("3 of 3 sessions");
    click(project("storefront"));
    expect(rows().map((r) => r.querySelector("input")!.checked)).toEqual([false, false, true]);
    expect([project("storefront").checked, project("storefront").indeterminate]).toEqual([false, false]);
    click(document.getElementById("session-effort-high")!);
    click(button("Change 1 session"));
    expect(mocks.change.mock.calls[0][0]).toEqual([{ projectName: "storefront-a", id: "t3" }]);
  });

  it("says Send, not Change, for a command", () => {
    expect(document.body.textContent).toContain("Change model and level");
    click(button("Command"));
    expect(document.body.textContent).toContain("Send a command");
    expect(document.body.textContent).not.toContain("Change model and level");
    expect(button("Send to 3 sessions").disabled).toBe(true);
    click(button("Select none"));
    expect(button("Send").disabled).toBe(true);
  });

  it("sends the command on Enter", () => {
    click(button("Command"));
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Command"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "/compact");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(sent()).toEqual({ kind: "command", text: "/compact" });
  });

  it("falls back on the pane when a session can't be read", async () => {
    mocks.state.mockRejectedValue(new Error("no such computer"));
    await open(pane("low"), "", "");
    expect(rows()[0].textContent).toContain("Low");
  });

  it("changes the model and the level together", () => {
    click(document.getElementById("session-effort-max")!);
    click(document.getElementById("session-model-haiku")!);
    click(button("Change 3 sessions"));
    expect(mocks.change.mock.calls[0][1]).toEqual({ kind: "pick", pick: { model: "haiku", effort: "max" }, ultracode: "" });
  });

  it("drops a session that closes while it is open", () => {
    click(document.getElementById("session-effort-high")!);
    act(() =>
      useProjectClaudeTabs.setState({ byProject: { storefront: { ids: ["t1", "t2"], selected: "t1", working: [], waiting: [] } } }),
    );
    expect(rows()).toHaveLength(2);
    expect(document.body.textContent).toContain("2 of 2 sessions");
    expect(document.body.textContent).not.toContain("checkout");
    click(button("Change 2 sessions"));
    expect(mocks.change.mock.calls[0][0]).toHaveLength(2);
  });

  it("can't change anything with no session ticked", () => {
    click(document.getElementById("session-effort-high")!);
    click(button("Select none"));
    expect(button("Change").disabled).toBe(true);
  });

  it("tells a screen reader which level is picked", () => {
    click(document.getElementById("session-effort-high")!);
    expect([checked("high"), checked("low")]).toEqual([true, false]);
  });
});
