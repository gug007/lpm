// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTaskView } from "./JobTaskView";
import type { JobHistoryEntry, JobInfo } from "../../../jobsFormat";
import type { ContentZoom } from "../../../hooks/useContentZoom";

const bridge = vi.hoisted(() => ({
  JobHistory: vi.fn(async () => [] as unknown),
  SendJobFollowup: vi.fn(async (..._args: unknown[]) => undefined as unknown),
  DeleteJobHistory: vi.fn(),
}));
const copied = vi.hoisted(() => [] as string[]);
vi.mock("../../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../../../highlight", () => ({ ensureLang: vi.fn(async () => false), tokenizeLines: vi.fn() }));
vi.mock("../../../copyToClipboard", () => ({
  copyToClipboard: async (text: string) => copied.push(text) > 0,
}));
vi.mock("../../InputComposer", () => ({ InputComposer: () => <div data-composer /> }));
vi.mock("./JobLiveConversation", () => ({ JobLiveConversation: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const zoom = {
  zoom: 1,
  percent: 100,
  canZoomIn: true,
  canZoomOut: true,
  surfaceRef: () => {},
} as unknown as ContentZoom;

const RUN: JobHistoryEntry = {
  at: 100,
  result: "completed",
  output: "Bumped 14 packages.",
  verified: false,
  verifyOutput: "FAIL billing.test.ts",
  verifyCommand: "pnpm test",
  verifyExitCode: 1,
};

const show = async (entries: JobHistoryEntry[], job: Partial<JobInfo> = {}) => {
  bridge.JobHistory.mockResolvedValue(entries);
  await act(async () => {
    root.render(
      <JobTaskView
        project="shop"
        job={{ id: "bump", label: "Bump", valid: true, enabled: true, runKind: "prompt", agent: "codex", ...job } as JobInfo}
        rootAt={100}
        refreshKey={0}
        zoom={zoom}
        onBack={() => {}}
        onStop={() => {}}
        onRunAgain={async () => {}}
        onWatch={() => {}}
        onChanged={() => {}}
        onOpenCopy={() => {}}
      />,
    );
  });
};

const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const blocks = () => [...host.querySelectorAll('[aria-label="Check failed"]')];

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  copied.length = 0;
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

describe("why a run's check failed", () => {
  it("shows the command, its exit code and its output, and sends them back to the agent", async () => {
    await show([RUN]);
    expect(blocks()[0].textContent).toContain("pnpm test");
    expect(blocks()[0].textContent).toContain("exit 1");
    expect(blocks()[0].textContent).toContain("FAIL billing.test.ts");
    await act(async () => button("Copy")!.click());
    expect(copied).toEqual(["FAIL billing.test.ts"]);
    await act(async () => button("Send to Codex")!.click());
    const [project, job, at, message] = bridge.SendJobFollowup.mock.calls[0];
    expect([project, job, at]).toEqual(["shop", "bump", 100]);
    expect(message).toContain("FAIL billing.test.ts");
    expect(button("Send to Codex")).toBeUndefined();
  });

  it("offers no second send once something followed the check", async () => {
    await show([RUN, { at: 200, result: "completed", follows: 100, output: "Fixed." }]);
    expect(blocks()).toHaveLength(1);
    expect(button("Send to Codex")).toBeUndefined();
    expect(button("Copy")).toBeDefined();
  });

  it("only explains a command's run, which has no agent, and waits while a run is on", async () => {
    await show([RUN], { runKind: "cmd" });
    expect(button("Copy")).toBeDefined();
    expect(button("Send to Codex")).toBeUndefined();
    await show([RUN], { running: true });
    expect(button("Send to Codex")!.disabled).toBe(true);
  });

  it("stays quiet about a check that passed", async () => {
    await show([{ ...RUN, verified: true }]);
    expect(blocks()).toHaveLength(0);
  });
});
