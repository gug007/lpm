// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentZoom } from "../../../hooks/useContentZoom";
import type { JobHistoryEntry, JobInfo } from "../../../jobsFormat";
import { useAppStore } from "../../../store/app";
import { useMemoryOpen } from "../../../store/memoryOpen";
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
const onPickProject = vi.fn();
const zoom = { zoom: 1, percent: 100, surfaceRef: () => {} } as unknown as ContentZoom;

const RUN: JobHistoryEntry = { at: 100, result: "completed", output: "Bumped 14 packages.", copy: "shop-2" };

let refreshes = 0;
const show = (fields: Partial<JobInfo>, entries: JobHistoryEntry[] = [RUN], project = "shop") => {
  refreshes += 1;
  bridge.JobHistory.mockResolvedValue(entries);
  return act(async () => {
    root.render(
      <JobMessages
        project={project}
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
        onPickProject={onPickProject}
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

describe("what an automation remembers", () => {
  const savedAt = Math.floor(Date.now() / 1000) - 2 * 3600 - 60;
  const task = { runKind: "prompt", description: "Make the checks pass.", agent: "claude" } as const;

  it("says when it was last saved and opens that session in the project's Memory tab", async () => {
    const openProjectDetailView = vi.fn();
    useAppStore.setState({ openProjectDetailView });
    await show({ ...task, memory: { session: "job-fix-ci", saved: [{ project: "shop", at: savedAt }] } });
    expect(host.textContent).toContain("Remembers earlier runs · saved 2h ago");
    await press("Open memory");
    expect(openProjectDetailView).toHaveBeenCalledWith("shop", "terminal");
    expect(useMemoryOpen.getState().open).toMatchObject({ project: "shop", session: "job-fix-ci" });
  });

  it("has nothing to open before the first save, and no line with Memory off", async () => {
    await show({ ...task, memory: { session: "job-fix-ci", saved: [{ project: "docs", at: savedAt }] } });
    expect(host.textContent).toContain("Remembers earlier runs · nothing saved yet");
    expect(button("Open memory")).toBeUndefined();
    await show(task);
    expect(host.textContent).not.toContain("Remembers");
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

describe("what it does", () => {
  const box = () => host.querySelector("p.line-clamp-2, p.whitespace-pre-wrap")!;

  it("says who follows the prompt, and opens all of it", async () => {
    const prompt = "Run the dependency update.\n\nThen fix whatever the upgrade breaks.";
    await show({ runKind: "prompt", agent: "codex", model: "gpt-9", description: prompt });
    expect(box().parentElement!.textContent).toContain("Codex · gpt-9");
    expect(box().className).toContain("line-clamp-2");
    expect(host.querySelector("[aria-label='Copy']")).toBeNull();
    await act(async () => (box() as HTMLElement).click());
    expect(box().className).toContain("whitespace-pre-wrap");
    expect(box().textContent).toBe(prompt);
    expect(host.querySelector("[aria-label='Copy']")).not.toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>("[aria-label='Show less']")!.click());
    expect(box().className).toContain("line-clamp-2");
  });

  it("says a command or an action is one", async () => {
    await show({ runKind: "cmd", description: "pnpm outdated" });
    expect(box().parentElement!.textContent).toBe("Commandpnpm outdated");
    useAppStore.setState({
      projects: [{ name: "shop", root: "/shop", actions: [{ name: "deploy", label: "Deploy the shop" }] } as unknown as ProjectInfo],
    });
    await show({ runKind: "action", description: "deploy" });
    expect(box().parentElement!.textContent).toBe("ActionDeploy the shop");
  });
});

describe("a shared automation", () => {
  const segments = () => [...host.querySelectorAll<HTMLButtonElement>("[aria-label='Project'] button")];
  const shared: Partial<JobInfo> = {
    source: "global",
    targets: ["shop", "blog", "api"],
    unread: 1,
    unreadIn: [{ project: "blog", count: 1 }],
  };

  it("switches between its projects, and marks the ones with something new", async () => {
    await show(shared);
    expect(segments().map((b) => b.textContent)).toEqual(["shop", "blog", "api"]);
    expect(segments().map((b) => b.querySelector("[role='img']") !== null)).toEqual([false, true, false]);
    expect(segments()[0].getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("3 projects");
    await act(async () => segments()[1].click());
    expect(onPickProject).toHaveBeenCalledWith("blog");
    await show(shared, [{ at: 200, result: "completed", output: "Moved next to 16.1." }], "blog");
    expect(bridge.JobHistory).toHaveBeenLastCalledWith("blog", "bump");
    expect(host.textContent).toContain("Moved next to 16.1.");
  });

  it("has no switch with one project", async () => {
    await show({ source: "global" });
    expect(segments()).toEqual([]);
  });
});
