// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentZoom } from "../../../hooks/useContentZoom";
import type { JobHere, JobLiveRun } from "../../../jobLiveRuns";
import type { JobHistoryEntry } from "../../../jobsFormat";
import { JobTaskView } from "./JobTaskView";

const bridge = vi.hoisted(() => ({
  JobHistory: vi.fn(async () => [] as unknown),
  SendJobFollowup: vi.fn(async (..._args: unknown[]) => undefined as unknown),
  DeleteJobHistory: vi.fn(),
}));
vi.mock("../../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../../bridge/commands")>()),
  ...bridge,
}));
vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../../../highlight", () => ({ ensureLang: vi.fn(async () => false), tokenizeLines: vi.fn() }));
vi.mock("../../InputComposer", () => ({
  InputComposer: ({ placeholder, disabled }: { placeholder: string; disabled?: boolean }) => (
    <div data-composer={disabled ? "closed" : "open"}>{placeholder}</div>
  ),
}));
vi.mock("./JobLiveConversation", () => ({ JobLiveConversation: () => <div data-live /> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onStop = vi.fn();
const onWatch = vi.fn();
const zoom = { zoom: 1, percent: 100, surfaceRef: () => {} } as unknown as ContentZoom;

const RUN: JobHistoryEntry = { at: 100, result: "completed", output: "Bumped 14 packages." };
const ASKED = "And the lockfile?";
const REPLY: JobHistoryEntry = { at: 200, result: "completed", follows: 100, question: ASKED, output: "Updated too." };
const replying: JobLiveRun = { project: "shop", since: 150, follows: 100, question: ASKED };

let refreshes = 0;
const show = (run: JobLiveRun | undefined, job: Partial<JobHere> = {}) =>
  act(async () => {
    refreshes += 1;
    root.render(
      <JobTaskView
        project="shop"
        job={{ id: "bump", valid: true, enabled: true, runKind: "prompt", running: !!run, run, ...job }}
        rootAt={100}
        refreshKey={refreshes}
        zoom={zoom}
        onBack={() => {}}
        onStop={onStop}
        onWatch={onWatch}
        onChanged={() => {}}
        onOpenCopy={() => {}}
      />,
    );
  });

const buttons = (text: string) => [...host.querySelectorAll("button")].filter((b) => b.textContent?.trim() === text);
const times = (text: string) => host.textContent!.split(text).length - 1;
const composer = () => host.querySelector<HTMLElement>("[data-composer]")!;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  bridge.JobHistory.mockResolvedValue([RUN]);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

describe("a reply still being answered", () => {
  it("shows once from the moment the page opens until its answer is in", async () => {
    await show(replying);
    expect(times(ASKED)).toBe(1);
    expect(host.querySelectorAll("[data-live]")).toHaveLength(1);
    expect(composer().textContent).toBe("Waiting for the run to finish…");
    expect(buttons("Stop")).toHaveLength(2);

    let answer: (rows: JobHistoryEntry[]) => void = () => {};
    bridge.JobHistory.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await show(undefined);
    expect(times(ASKED)).toBe(1);

    await act(async () => answer([RUN, REPLY]));
    expect(times(ASKED)).toBe(1);
    expect(host.textContent).toContain("Updated too.");
    expect(host.querySelector("[data-live]")).toBeNull();
    expect(composer().dataset.composer).toBe("open");
  });

  it("doesn't show it again when its entry is in before the run is over", async () => {
    bridge.JobHistory.mockResolvedValue([RUN, REPLY]);
    await show(replying);
    expect(times(ASKED)).toBe(1);
    expect(host.textContent).not.toContain("newer run");
  });

  it("goes away when it was stopped and left nothing", async () => {
    await show(replying);
    await show(undefined);
    expect(times(ASKED)).toBe(0);
    expect(composer().dataset.composer).toBe("open");
  });

  it("greys out Stop once it's pressed", async () => {
    await show({ ...replying, stopping: true });
    expect(host.textContent).toContain("Stopping…");
    expect(buttons("Stop").every((b) => b.disabled)).toBe(true);
  });
});

describe("a finished run while another one is going", () => {
  it("leaves the other run alone and says when a reply can be sent", async () => {
    await show({ project: "shop", since: 150 });
    expect(buttons("Stop")).toHaveLength(0);
    expect(host.textContent).toContain("A newer run is going.");
    expect(composer().dataset.composer).toBe("closed");
    expect(composer().textContent).toBe("You can reply here when the newer run ends…");
    await act(async () => buttons("Watch it")[0].click());
    expect(onWatch).toHaveBeenCalledWith(undefined);
  });

  it("watches a reply to another run in that run's conversation", async () => {
    bridge.JobHistory.mockResolvedValue([RUN, { at: 300, result: "completed", output: "Later run." }]);
    await show({ ...replying, follows: 300 });
    expect(host.textContent).toContain("A reply to another run is going.");
    expect(host.textContent).not.toContain(ASKED);
    await act(async () => buttons("Watch it")[0].click());
    expect(onWatch).toHaveBeenCalledWith(300);
  });

  it("doesn't guess which run it is when an older lpm can't say", async () => {
    await show({ project: "shop", unexplained: true });
    expect(host.textContent).toContain("This automation is running.");
    expect(composer().textContent).toBe("You can reply here when the run ends…");
  });
});

describe("what a run said", () => {
  it("keeps a command's output as printed and formats an agent's message", async () => {
    const output = "# summary\ndb        rows\naccounts  1204";
    bridge.JobHistory.mockResolvedValue([{ ...RUN, output, durationSecs: 48 }]);
    await show(undefined, { runKind: "cmd" });
    expect(host.querySelector("pre")?.textContent).toBe(output);
    await show(undefined);
    expect(host.querySelector("pre")).toBeNull();
    expect(host.querySelector(".markdown-body h1")?.textContent).toBe("summary");
  });
});
