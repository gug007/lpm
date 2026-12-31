// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MACHINE } from "../../machineWords";
import { makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import type { HandoffTarget } from "../../sessionHandoff";

const mocks = vi.hoisted(() => ({
  HandoffSend: vi.fn(),
  HandoffTake: vi.fn(),
  StopTerminal: vi.fn(async () => {}),
  queueSpawnTask: vi.fn(),
  toasts: new Map<string, string>(),
  shown: [] as { id?: string; description?: string; action?: { label: string; onClick: () => void } }[],
  openView: vi.fn(),
}));

vi.mock("../../../bridge/commands", () => mocks);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../store/app", () => ({
  useAppStore: { getState: () => ({ queueSpawnTask: mocks.queueSpawnTask, selectProject: vi.fn(), projects: [], openProjectDetailView: mocks.openView }) },
}));
vi.mock("../../notifications/toast", () => {
  const show = (message: string, options: { id?: string } = {}) => {
    const id = options.id ?? `toast-${mocks.toasts.size}`;
    mocks.toasts.set(id, message);
    mocks.shown.push(options);
    return id;
  };
  return { toast: { loading: show, success: show, error: show } };
});
vi.mock("../../components/InteractivePane", () => ({ interactiveSessions: new Map(), disposeInteractivePaneSession: vi.fn() }));
vi.mock("./useClaudeAccountSwitch", () => ({ CONTINUE_PROMPT: "Continue" }));

import { useSessionHandoff } from "./useSessionHandoff";

const SESSION = "096d0c64-cebc-437e-8b9d-38a97cfd3fdf";
const STUDIO: HandoffTarget = { slug: "ab12cd34", label: "Studio", project: "peer-ab12cd34-api", root: "/api" };
let root: Root;
let move: ReturnType<typeof useSessionHandoff>;

function Harness({ project }: { project: string }) {
  const tab = makeTerminal("t1", "Claude", { startCmd: "claude", resumeCmd: `claude --resume ${SESSION}` });
  const tree: PaneNode = makePaneLeaf("p1", [tab], 0);
  move = useSessionHandoff({
    projectName: project,
    treeRef: { current: tree },
    closeTerminal: vi.fn(),
    restartTerminal: vi.fn(async () => {}),
    forward: vi.fn(),
  });
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.toasts.clear();
  mocks.shown.length = 0;
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("continuing a session on another computer", () => {
  it("leaves no failure on screen once a later try worked", async () => {
    act(() => root.render(<Harness project="api" />));
    mocks.HandoffSend.mockResolvedValueOnce({ error: "no saved conversation yet", branch: "", carriesOn: false });
    expect(await move("t1", STUDIO)).toBe(false);
    expect([...mocks.toasts.values()]).toEqual(["Couldn't move Claude to Studio"]);

    mocks.HandoffSend.mockResolvedValueOnce({ branch: "main", carriesOn: false });
    expect(await move("t1", STUDIO)).toBe(true);
    expect([...mocks.toasts.values()]).toEqual(["Claude continues on Studio"]);
  });

  it("opens the project whose own work was in the way, on the computer it is on", async () => {
    act(() => root.render(<Harness project="api" />));
    const busy = "api has uncommitted changes of its own. Commit or discard them, then try again";
    mocks.HandoffSend.mockResolvedValueOnce({ error: busy, branch: "", carriesOn: false });
    await move("t1", STUDIO);
    const { description, action } = mocks.shown.at(-1)!;
    expect(description).toBe("api on Studio has uncommitted changes. Commit or discard them, then try again.");
    expect(action?.label).toBe("Open api there");
    action?.onClick();
    expect(mocks.openView).toHaveBeenCalledWith("peer-ab12cd34-api", "changes");

    const commits = "main has commits in api that the incoming work doesn't include. Push or merge them first";
    mocks.HandoffSend.mockResolvedValueOnce({ error: commits, branch: "", carriesOn: false });
    await move("t1", STUDIO);
    expect(mocks.shown.at(-1)?.description).toContain("main in api on Studio has commits");
    expect(mocks.shown.at(-1)?.action?.label).toBe("Open api there");

    mocks.HandoffSend.mockResolvedValueOnce({ error: "the changes didn't arrive", branch: "", carriesOn: false });
    await move("t1", STUDIO);
    expect(mocks.shown.at(-1)).toMatchObject({ description: "the changes didn't arrive", action: undefined });
  });

  it("names this computer as said inside a sentence", async () => {
    act(() => root.render(<Harness project="peer-ab12cd34-api" />));
    mocks.HandoffTake.mockResolvedValueOnce({ branch: "main", carriesOn: false });
    expect(await move("t1", { ...STUDIO, label: MACHINE.ThisMachine, project: "api" })).toBe(true);
    expect([...mocks.toasts.values()][0]).toBe(`Claude continues on ${MACHINE.thisMachine}`);
  });
});
