import { beforeEach, describe, expect, it, vi } from "vitest";

const scheduled = vi.hoisted(() => [] as unknown[]);

vi.mock("../store/sendLater", () => ({
  schedulePrompt: vi.fn(async (p: unknown) => {
    scheduled.push(p);
    return p;
  }),
}));
vi.mock("../projectStatusEntries", () => ({
  refreshStatusEntries: vi.fn(async () => {}),
  projectStatusEntries: (project: string) =>
    project === "lpm" ? [{ key: "claude_code_x", value: "Running", paneID: "t2", timestamp: 1 }] : [],
}));

import { useTerminalTargets } from "../store/terminalTargets";
import { answerWhenDone, findWatched, type WhenDoneRequest } from "./whenDoneRequest";

const ask = (over: Partial<WhenDoneRequest>): WhenDoneRequest => ({
  own: "t1",
  tab: "t2",
  project: "lpm",
  text: "run /simplify",
  starting: [],
  ...over,
});

describe("lpm when-done in the window", () => {
  beforeEach(() => {
    scheduled.length = 0;
    useTerminalTargets.getState().setProjectTargets("lpm", [
      { id: "t1", label: "reviewer", emoji: "", historyKey: "k1", agent: "claude" },
      { id: "t2", label: "Builder", emoji: "", historyKey: "k2", agent: "claude" },
      { id: "t3", label: "zsh", emoji: "", historyKey: "k3", agent: "" },
      { id: "t4", label: "idle one", emoji: "", historyKey: "k4", agent: "codex" },
    ]);
    useTerminalTargets.getState().setProjectTargets("api", [
      { id: "t9", label: "Builder", emoji: "", historyKey: "k9", agent: "claude" },
    ]);
  });

  it("queues the prompt for the asking tab, waiting on the other", async () => {
    expect(await answerWhenDone(ask({}))).toMatchObject({ ok: true, result: "queued", name: "Builder" });
    expect(scheduled).toEqual([
      expect.objectContaining({
        projectName: "lpm",
        historyKey: "k1",
        kind: "done",
        text: "run /simplify",
        after: { projectName: "lpm", historyKey: "k2", label: "Builder" },
      }),
    ]);
  });

  it("finds a name in the asking tab's project, and an id anywhere", () => {
    const tabs = Object.entries(useTerminalTargets.getState().byProject).flatMap(([project, list]) =>
      list.map((t) => ({ ...t, project })),
    );
    expect(findWatched(tabs, "builder", "lpm").map((t) => t.id)).toEqual(["t2"]);
    expect(findWatched(tabs, "t9", "lpm").map((t) => t.id)).toEqual(["t9"]);
  });

  it("queues nothing for an agent that isn't working, unless lpm run just opened it", async () => {
    expect(await answerWhenDone(ask({ tab: "t4" }))).toMatchObject({ ok: true, result: "idle" });
    expect(scheduled).toEqual([]);
    expect(await answerWhenDone(ask({ tab: "t4", starting: ["t4"] }))).toMatchObject({ result: "queued" });
  });

  it("refuses its own tab, a shell, an unknown tab and a run outside a tab", async () => {
    expect(await answerWhenDone(ask({ tab: "t1" }))).toMatchObject({ ok: false, result: "own" });
    expect(await answerWhenDone(ask({ tab: "t3" }))).toMatchObject({ ok: false, result: "noAgent" });
    const unknown = await answerWhenDone(ask({ tab: "nope" }));
    expect(unknown).toMatchObject({ ok: false, result: "notFound" });
    expect("tabs" in unknown && unknown.tabs.map((t) => t.tab)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(await answerWhenDone(ask({ own: "elsewhere" }))).toMatchObject({ ok: false, result: "notInTab" });
    expect(await answerWhenDone(ask({ text: "  " }))).toMatchObject({ ok: false, result: "empty" });
    expect(scheduled).toEqual([]);
  });
});
