// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentZoom } from "../../../hooks/useContentZoom";
import type { JobHistoryEntry, JobInfo } from "../../../jobsFormat";
import { useAppStore } from "../../../store/app";
import type { ProjectInfo } from "../../../types";
import { JobMessages } from "./JobMessages";

const bridge = vi.hoisted(() => ({
  JobHistory: vi.fn(async () => [] as unknown),
  JobLiveOutput: vi.fn(async () => null as unknown),
}));
vi.mock("../../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../../../highlight", () => ({ ensureLang: vi.fn(async () => false), tokenizeLines: vi.fn() }));
vi.mock("../../DeleteCopyDialog", () => ({
  DeleteCopyDialog: ({ copy }: { copy: ProjectInfo }) => <div data-asking={copy.name} />,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onStop = vi.fn();
const onOpenCopy = vi.fn();
const onOpenTask = vi.fn();
const onOpenLive = vi.fn();
const zoom = { zoom: 1, percent: 100, surfaceRef: () => {} } as unknown as ContentZoom;

const RUN: JobHistoryEntry = { at: 100, result: "completed", output: "Bumped 14 packages.", copy: "shop-2" };

let refreshes = 0;
const show = (fields: Partial<JobInfo>, entries: JobHistoryEntry[] = [RUN]) => {
  refreshes += 1;
  bridge.JobHistory.mockResolvedValue(entries);
  return act(async () => {
    root.render(
      <JobMessages
        project="shop"
        job={{ id: "bump", valid: true, enabled: true, targets: ["shop"], ...fields }}
        refreshKey={refreshes}
        zoom={zoom}
        onBack={() => {}}
        onEdit={() => {}}
        onRunNow={() => {}}
        onStop={onStop}
        onToggleEnabled={() => {}}
        onOpenCopy={onOpenCopy}
        onOpenTask={onOpenTask}
        onOpenLive={onOpenLive}
        onSeenUpTo={() => {}}
      />,
    );
  });
};

const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const press = (text: string) => act(async () => button(text)!.click());

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAppStore.setState({ projects: [{ name: "shop-2", root: "/shop-2", parentName: "shop" } as ProjectInfo] });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useAppStore.setState({ projects: [], removingNames: new Set() });
  vi.clearAllMocks();
});

describe("an automation held up by its last copy", () => {
  const holds = [{ project: "shop", copy: "shop-2", copyName: "shop-2", since: 100 }];
  const SKIPPED: JobHistoryEntry = { at: 200, result: "skipped-pending-copy", count: 812 };

  it("says so once, with the ways to look the copy over and to remove it", async () => {
    await show({ holds }, [RUN, SKIPPED]);
    expect(host.textContent).toContain("It runs again once you remove shop-2, the last run's copy.");
    expect(host.textContent).not.toContain("Skipped");
    expect(host.textContent).not.toContain("812");
    expect(button("Run now")!.disabled).toBe(true);
    await press("Open copy");
    expect(onOpenCopy).toHaveBeenCalledWith("shop-2");
    await press("Remove copy…");
    expect(host.querySelector("[data-asking=shop-2]")).not.toBeNull();
  });

  it("waits while the copy is being removed, and lets go once it's gone", async () => {
    useAppStore.setState({ removingNames: new Set(["shop-2"]) });
    await show({ holds });
    expect(button("Removing…")!.disabled).toBe(true);
    await show({}, [RUN, SKIPPED]);
    expect(host.textContent).not.toContain("On hold");
    expect(host.textContent).toContain("Skipped — the last run's copy was still there");
    expect(button("Run now")!.disabled).toBe(false);
  });

  it("offers nothing to press for a copy this computer doesn't list", async () => {
    useAppStore.setState({ projects: [] });
    await show({ holds });
    expect(host.textContent).toContain("shop-2, the last run's copy.");
    expect(button("Remove copy…")).toBeUndefined();
  });
});

describe("what stands where the next run would", () => {
  const nextFireAt = Math.floor(Date.now() / 1000) + 5 * 3600;

  it("says the same as the list while a question waits, and the next run once it's answered", async () => {
    const ask = { id: "q", askedAt: 1, status: "open", project: "shop", questions: [] };
    await show({ nextFireAt, ask, asks: [ask] });
    expect(host.textContent).toContain("On hold until you answer");
    await show({ nextFireAt });
    expect(host.textContent).not.toContain("On hold");
    expect(host.textContent).toContain("Next run");
  });
});

describe("an automation running in several projects", () => {
  const targets = ["shop", "docs", "api"];
  const since = Math.floor(Date.now() / 1000) - 245;

  it("stops this project's run or all of them, whichever is pressed", async () => {
    const liveRuns = targets.map((project) => ({ project, since }));
    await show({ running: true, targets, liveRuns });
    expect(host.textContent).toContain("Running here and in 2 more projects — 4m");
    await press("Stop in shop");
    expect(onStop).toHaveBeenLastCalledWith("shop");
    await press("Stop all 3");
    expect(onStop).toHaveBeenLastCalledWith(undefined);
  });

  it("points at a run elsewhere without claiming it's here", async () => {
    await show({ running: true, targets, liveRuns: [{ project: "docs", since }] });
    expect(host.textContent).toContain("Running in docs — 4m");
    expect(bridge.JobLiveOutput).not.toHaveBeenCalled();
    await press("Stop in docs");
    expect(onStop).toHaveBeenLastCalledWith("docs");
  });

  it("opens a reply under way in its conversation", async () => {
    await show({ running: true, liveRuns: [{ project: "shop", follows: 100, question: "And the lockfile?" }] });
    await act(async () => host.querySelector<HTMLElement>('[title="Open this run"]')!.click());
    expect(onOpenTask).toHaveBeenCalledWith(100);
    expect(onOpenLive).not.toHaveBeenCalled();
  });
});
