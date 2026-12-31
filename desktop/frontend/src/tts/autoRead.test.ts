import { afterEach, beforeEach, expect, it, vi } from "vitest";

const answers = vi.hoisted(() => ({ byTab: {} as Record<string, string> }));
const reader = vi.hoisted(() => ({ shown: null as { markdown: string; read: () => void } | null }));

vi.mock("../../bridge/commands", () => ({ AgentLastAnswer: async (_: string, __: string, id: string) => answers.byTab[id] ?? "" }));
vi.mock("../../bridge/runtime", () => ({ EventsEmit: vi.fn(), EventsOn: vi.fn() }));
vi.mock("../mirror", () => ({ REALM: { id: "main" } }));
vi.mock("./chatReading", () => ({ chatReader: () => ({ newest: () => reader.shown }) }));
vi.mock("../agentToasts", () => {
  return {
    everyAgent: (projects: { name: string; rows: unknown[] }[]) => projects.map((p) => ({ project: p.name, rows: p.rows })),
    agentChanges: (seen: Map<string, string>, all: { project: string; rows: { key: string; state: string }[] }[]) => {
      const arrivals = [];
      for (const { project, rows } of all)
        for (const row of rows) {
          const before = seen.get(row.key);
          seen.set(row.key, row.state);
          if (before !== undefined && before !== row.state) arrivals.push({ project, row });
        }
      return { arrivals, settled: [] };
    },
  };
});
vi.mock("../store/app", async () => ({ useAppStore: (await import("zustand")).create(() => ({ projects: [] })) }));
vi.mock("../store/globalAgentStatus", async () => ({
  useGlobalAgentStatus: (await import("zustand")).create(() => ({ entries: [] })),
}));
vi.mock("../store/settings", async () => ({
  useSettingsStore: (await import("zustand")).create(() => ({ ttsEnabled: true })),
}));
vi.mock("../store/dictation", async () => ({ useDictationStore: (await import("zustand")).create(() => ({ phase: "idle" })) }));
vi.mock("../store/tts", async () => ({
  useTTSStore: (await import("zustand")).create((set) => ({
    status: "idle",
    read: vi.fn(async () => set({ status: "playing" })),
  })),
}));
vi.mock("../store/terminalTargets", async () => {
  const { create } = await import("zustand");
  const tab = (id: string) => ({ id, label: id, historyKey: `key-${id}`, chat: { provider: "claude", sessionId: id } });
  const byProject = { app: [tab("a"), tab("b")] };
  return {
    useTerminalTargets: create(() => ({ byProject })),
    terminalTarget: (id: string) => byProject.app.find((t) => t.id === id) ?? null,
  };
});

import { useAppStore } from "../store/app";
import { useDictationStore } from "../store/dictation";
import { useTTSStore } from "../store/tts";
import { watchAutoRead } from "./autoRead";
import { setAutoRead, useAutoReadTabs } from "./autoReadTabs";

const set = (store: unknown, state: object) => (store as { setState: (s: object) => void }).setState(state);
const read = () => useTTSStore.getState().read as unknown as ReturnType<typeof vi.fn>;
const heard = () => read().mock.calls.map(([spoken]) => (spoken as { text: string }).text);
const states: Record<string, string> = {};
const turn = async (tab: string, state: string, answer?: string) => {
  states[tab] = state;
  if (answer !== undefined) answers.byTab[tab] = answer;
  set(useAppStore, {
    projects: [{ name: "app", rows: Object.entries(states).map(([id, s]) => ({ key: id, terminalId: id, state: s })) }],
  });
  await vi.advanceTimersByTimeAsync(0);
};

let stop: () => void;
beforeEach(async () => {
  vi.useFakeTimers();
  for (const tab of useAutoReadTabs.getState().tabs) setAutoRead(tab, false);
  read().mockClear();
  set(useTTSStore, { status: "idle" });
  set(useDictationStore, { phase: "idle" });
  reader.shown = null;
  answers.byTab = { a: "Old answer.", b: "Old answer." };
  stop = watchAutoRead();
  await turn("a", "working");
  await turn("b", "working");
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

const on = async (tab: string) => {
  setAutoRead(`key-${tab}`, true);
  await vi.advanceTimersByTimeAsync(0);
};

it("reads nothing in a tab that wasn't picked", async () => {
  await turn("a", "done", "All green.");
  expect(heard()).toEqual([]);
});

it("reads the answer once the agent is done, and names its tab", async () => {
  await on("a");
  await turn("a", "done", "All **green**.");
  expect(heard()).toEqual(["All green."]);
  expect(read().mock.calls[0][2]).toEqual({ projectName: "app", terminalId: "a", label: "a" });
});

it("waits for an answer that's written a moment late, and never repeats the old one", async () => {
  await on("a");
  await turn("a", "done");
  expect(heard()).toEqual([]);
  answers.byTab.a = "Late one.";
  await vi.advanceTimersByTimeAsync(800);
  expect(heard()).toEqual(["Late one."]);
  set(useTTSStore, { status: "idle" });
  await turn("a", "working");
  await turn("a", "done");
  await vi.advanceTimersByTimeAsync(5000);
  expect(heard()).toEqual(["Late one."]);
});

it("keeps a reply that comes during another reading for after it", async () => {
  await on("a");
  await on("b");
  await turn("a", "done", "From a.");
  await turn("b", "done", "From b.");
  expect(heard()).toEqual(["From a."]);
  set(useTTSStore, { status: "idle" });
  expect(heard()).toEqual(["From a.", "From b."]);
});

it("never starts over a dictation", async () => {
  await on("a");
  set(useDictationStore, { phase: "recording" });
  await turn("a", "done", "All green.");
  expect(heard()).toEqual([]);
  set(useDictationStore, { phase: "idle" });
  expect(heard()).toEqual(["All green."]);
});

it("lets a reply on screen read itself", async () => {
  await on("a");
  const mine = vi.fn();
  reader.shown = { markdown: "All green.", read: mine };
  await turn("a", "done", "All green.\n");
  expect(mine).toHaveBeenCalledOnce();
  expect(heard()).toEqual([]);
});
