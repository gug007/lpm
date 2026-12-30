// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ StopJobRun: vi.fn(async () => undefined) }));
const setView = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => bridge);
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ projects: [], setView }) } }));

import type { JobInfo } from "../jobsFormat";
import { useAutomationOpen } from "../store/automationOpen";
import { publishJobsAtWork } from "../store/jobsAtWork";
import { SidebarJobRows } from "./SidebarJobRows";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const running = (over: Partial<JobInfo> = {}): JobInfo => ({
  id: "bump",
  label: "Nightly bump",
  valid: true,
  enabled: true,
  targets: ["web"],
  running: true,
  liveRuns: [{ project: "web", since: Math.floor(Date.now() / 1000) - 1265 }],
  ...over,
});
const publish = (...jobs: JobInfo[]) => act(() => publishJobsAtWork(jobs));
const line = () => host.querySelector<HTMLButtonElement>("[data-job-row]");
const item = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<SidebarJobRows projectName="web" label="Web" />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  publishJobsAtWork([]);
  useAutomationOpen.getState().clear();
  vi.clearAllMocks();
});

describe("a project's automations at work", () => {
  it("show while they run and go once they end", () => {
    expect(host.innerHTML).toBe("");
    publish(running());
    expect(line()?.textContent).toBe("Nightly bump21m");
    publish(running({ running: false, liveRuns: undefined }));
    expect(host.innerHTML).toBe("");
  });

  it("open their run on a click", () => {
    publish(running());
    act(() => line()!.click());
    expect(useAutomationOpen.getState().request).toEqual({ id: "bump", project: "web", host: null, show: "live" });
    expect(setView).toHaveBeenCalledWith("scheduled");
  });

  it("offer Stop on a right click, once", () => {
    publish(running());
    act(() => void line()!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    act(() => item("Stop")!.click());
    expect(bridge.StopJobRun).toHaveBeenCalledWith("web", "bump");
    expect(item("Stop")).toBeUndefined();

    publish(running({ liveRuns: [{ project: "web", since: 1, stopping: true }] }));
    expect(line()?.title).toBe("Stopping… — automation in Web");
    act(() => void line()!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    expect((item("Stop") as HTMLButtonElement).disabled).toBe(true);
  });

  it("turn amber while one waits for an answer", () => {
    const question = { id: "a", askedAt: 1, status: "open", project: "web", at: 7, questions: [] };
    publish(running({ running: false, liveRuns: undefined, ask: question }));
    expect(line()?.title).toContain("Waiting for your answer");
    expect(line()?.querySelector(".sidebar-waiting")).not.toBeNull();
    act(() => line()!.click());
    expect(useAutomationOpen.getState().request?.show).toBe(7);
  });
});
