// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../peer/usePeerState";
import type { ProjectInfo, StatusEntry } from "../types";

const mocks = vi.hoisted(() => ({ projects: [] as unknown[], peers: [] as unknown[], loaded: true }));
vi.mock("../store/app", () => ({
  useAppStore: (select: (state: unknown) => unknown) => select({ projects: mocks.projects }),
}));
vi.mock("../peer/usePeerState", () => ({
  usePeerState: () => ({ state: { peers: mocks.peers }, loaded: mocks.loaded }),
}));

import { planMoves } from "../agentMovePlan";
import { MoveAgentsDialog } from "./MoveAgentsDialog";

const agent = (paneID: string): StatusEntry => ({
  key: `claude_code_${paneID}`,
  value: "Running",
  priority: 0,
  timestamp: 0,
  paneID,
});
const project = (name: string, ...tabs: string[]) =>
  ({ name, root: `/code/${name}`, isRemote: false, statusEntries: tabs.map(agent) }) as unknown as ProjectInfo;
const STUDIO = { slug: "aaaaaaaa", connected: true, supportsHandoff: true } as PeerClient;

let container: HTMLDivElement;
let root: Root;
const onCancel = vi.fn();
const onMove = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
  mocks.peers = [STUDIO];
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(listedWith: ProjectInfo[], now: ProjectInfo[]) {
  mocks.projects = now;
  const listed = planMoves(listedWith, STUDIO, "Mac Studio");
  act(() =>
    root.render(<MoveAgentsDialog slug="aaaaaaaa" alias="Mac Studio" listed={listed} onCancel={onCancel} onMove={onMove} />),
  );
}
const twin = project("peer-aaaaaaaa-api");
const rows = () => [...document.querySelectorAll("li")].map((li) => li.textContent);
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;

describe("MoveAgentsDialog", () => {
  it("counts the agents that go and says why another stays", () => {
    const all = [project("api", "t1", "t2"), project("web", "t3"), twin];
    show(all, all);
    expect(document.body.textContent).toContain("Move 2 agents to Mac Studio?");
    expect(rows()).toHaveLength(3);
    expect(rows()[2]).toContain("Stays, not on Mac Studio");
    act(() => button("Move 2 agents").click());
    expect(onMove).toHaveBeenCalledOnce();
  });

  it("leaves out the ones unticked, and has nothing to move with none ticked", () => {
    const all = [project("api", "t1", "t2"), project("web", "t3"), twin];
    show(all, all);
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes().map((box) => box.checked)).toEqual([true, true]);
    act(() => boxes()[1].click());
    expect(document.body.textContent).toContain("Move 1 agent to Mac Studio?");
    expect(rows()[1]).toContain("Stays here");
    act(() => button("Move 1 agent").click());
    expect(onMove.mock.calls[0][0].map((a: { terminalId: string }) => a.terminalId)).toEqual(["t1", "t3"]);

    act(() => boxes()[0].click());
    expect(button("Move agents").disabled).toBe(true);
  });

  it("moves nothing on Cancel", () => {
    const all = [project("api", "t1"), twin];
    show(all, all);
    act(() => button("Cancel").click());
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("keeps up with one that ended, and never adds one that started", () => {
    show([project("api", "t1", "t2"), twin], [project("api", "t2", "t9"), twin]);
    expect(document.body.textContent).toContain("Move 1 agent to Mac Studio?");
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toContain("Ended");
  });

  it("can't be confirmed once the computer drops", () => {
    mocks.peers = [{ ...STUDIO, connected: false }];
    const all = [project("api", "t1"), twin];
    show(all, all);
    expect(document.body.textContent).toContain("No agents can move to Mac Studio now");
    expect(button("Move agents").disabled).toBe(true);
  });
});
