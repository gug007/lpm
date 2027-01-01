// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create, type StoreApi, type UseBoundStore } from "zustand";

type Reading = { status: string; origin: { projectName: string; terminalId: string; label: string } | null };

const calls = vi.hoisted(() => ({ togglePause: vi.fn(), stopReading: vi.fn() }));
const stores = vi.hoisted(() => ({ tts: null as unknown as UseBoundStore<StoreApi<Reading>> }));
vi.mock("../store/tts", () => {
  stores.tts = create<Reading>(() => ({ status: "idle", origin: null }));
  return { useTTSStore: (select: (s: object) => unknown) => stores.tts((s) => select({ ...s, ...calls })) };
});
const app = vi.hoisted(() => ({ projects: [] }));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: typeof app) => unknown) => select(app) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { SidebarAgentRows } from "./SidebarAgentRows";
import type { SidebarAgentRow } from "../sidebarAgents";
import { foldedReading } from "../sidebarReading";

const agent = (key: string, terminalId: string): SidebarAgentRow => ({
  key,
  keys: [key],
  state: "done",
  title: `Task ${key}`,
  provider: "Claude Code",
  shared: [],
  holdsError: false,
  terminalId,
  since: Date.now() - 60_000,
});
const ROWS = [agent("a", "%1"), agent("b", "%2")];

let host: HTMLDivElement;
let root: Root;
const onOpenAgent = vi.fn();
const labelled = (label: string) => [...host.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`)];
const read = (status: string, terminalId = "%2") =>
  act(() => stores.tts.setState({ status, origin: { projectName: "app", terminalId, label: "Task b" } }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(calls).forEach((c) => c.mockClear());
  onOpenAgent.mockClear();
  stores.tts.setState({ status: "idle", origin: null });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<SidebarAgentRows projectName="app" agents={ROWS} onOpenAgent={onOpenAgent} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the row being read aloud", () => {
  it("shows nothing while nothing is read", () => {
    expect(labelled("Pause reading")).toHaveLength(0);
    expect(labelled("Stop reading")).toHaveLength(0);
  });

  it("puts the bars before its name and pauses from them without opening the tab", () => {
    read("playing");
    const lead = host.querySelector<HTMLButtonElement>('[data-agent-row="b"] ~ span > button')!;
    expect(lead.getAttribute("aria-label")).toBe("Pause reading");
    expect(host.querySelector('[data-agent-row="a"]')!.parentElement!.querySelector("[aria-label$='reading']")).toBe(
      null,
    );
    act(() => lead.click());
    expect(calls.togglePause).toHaveBeenCalledOnce();
    expect(onOpenAgent).not.toHaveBeenCalled();
  });

  it("offers Pause and Stop ahead of the row's own buttons", () => {
    read("playing");
    const end = host.querySelector<HTMLElement>('[data-agent-row="b"] ~ div')!;
    const names = [...end.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Pause reading", "Stop reading", "Agent settings for Task b", "Archive Task b"]);
    act(() => end.querySelector<HTMLButtonElement>('[aria-label="Stop reading"]')!.click());
    expect(calls.stopReading).toHaveBeenCalledOnce();
  });

  it("offers Play once paused, and nothing to press while the voice is prepared", () => {
    read("paused");
    expect(labelled("Resume reading")).toHaveLength(2);
    read("loading");
    const preparing = labelled("Preparing voice");
    expect(preparing).toHaveLength(2);
    expect(preparing.every((b) => b.getAttribute("aria-disabled") === "true")).toBe(true);
  });
});

describe("foldedReading", () => {
  it("names the tab only when it's folded away among the rows", () => {
    expect(foldedReading("%2", ROWS, [])).toBe("%2");
    expect(foldedReading("%2", ROWS, [ROWS[1]])).toBe(null);
    expect(foldedReading("%9", ROWS, [])).toBe(null);
    expect(foldedReading(null, ROWS, [])).toBe(null);
  });
});
