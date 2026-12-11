// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_RUNNING, type ProjectInfo } from "../types";
import type { UpdateImpact } from "../updateImpact";

const bridge = vi.hoisted(() => ({
  install: vi.fn<() => Promise<void>>(),
  cancel: vi.fn<() => Promise<boolean>>(),
  scheduled: vi.fn<() => Promise<unknown>>(),
  cancelScheduled: vi.fn<() => Promise<boolean>>(),
  notes: vi.fn<() => Promise<unknown>>(),
  survives: vi.fn<() => Promise<boolean>>(),
  impact: vi.fn<() => Promise<unknown>>(),
  schedule: vi.fn<() => Promise<unknown>>(),
  info: vi.fn(),
  listeners: new Map<string, (payload: unknown) => void>(),
  projects: [] as ProjectInfo[],
}));

vi.mock("../../bridge/commands", () => ({
  InstallUpdate: bridge.install,
  CancelUpdate: bridge.cancel,
  ScheduledUpdate: bridge.scheduled,
  CancelScheduledUpdate: bridge.cancelScheduled,
  ReleaseNotes: bridge.notes,
  TerminalsSurviveQuit: bridge.survives,
  UpdateImpact: bridge.impact,
  ScheduleUpdate: bridge.schedule,
}));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { info: bridge.info }) }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    bridge.listeners.set(name, cb);
    return () => bridge.listeners.delete(name);
  },
}));
vi.mock("../releasePage", () => ({ UPDATES_INSTALL_IN_APP: true }));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ projects: bridge.projects }), subscribe: () => () => {} },
}));
vi.mock("../store/globalAgentStatus", () => ({
  useGlobalAgentStatus: { getState: () => ({ entries: [] }), subscribe: () => () => {} },
}));

import { useUpdateImpactState } from "../store/updateImpact";
import { IDLE_UPDATE_INSTALL, useUpdateInstallState } from "../store/updateInstall";
import { SidebarUpdateRow } from "./SidebarUpdateRow";
import { useUpdateInstall } from "./useUpdateInstall";

let host: HTMLDivElement;
let root: Root;
let settleInstall: { resolve: () => void; reject: (err: unknown) => void };

function Harness() {
  const update = useUpdateInstall();
  return (
    <>
      <SidebarUpdateRow currentVersion="0.6.15" latestVersion="0.6.16" update={update} onUpdate={update.request} />
      {update.dialogs}
    </>
  );
}

const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  );
const row = () => document.querySelector<HTMLButtonElement>('button[aria-label="Update to 0.6.16"]');
const text = () => document.body.textContent ?? "";

const click = async (target: HTMLButtonElement | null | undefined) => {
  if (!target) throw new Error("no such button");
  await act(async () => target.click());
};

const emit = (name: string, payload: unknown) => act(() => bridge.listeners.get(name)?.(payload));

const impact = (over: Partial<UpdateImpact> = {}): UpdateImpact => ({
  keeps: 0,
  stops: [],
  waits: [],
  hosting: true,
  ...over,
});
const agentStopsInApi = impact({ keeps: 2, stops: [{ project: "api", name: "api", agents: 1, terminals: 0 }] });
const testsRunInWeb = impact({ waits: [{ project: "web", name: "web", action: "test" }] });

const mount = () => act(async () => root.render(<Harness />));

const busyProject = (): ProjectInfo => ({
  name: "api",
  session: "api",
  root: "/Users/dev/api",
  running: true,
  services: [],
  allServices: [],
  actions: [],
  profiles: [],
  activeProfile: "",
  isRemote: false,
  statusEntries: [
    { key: "claude_code_a", value: STATUS_RUNNING, priority: 0, timestamp: Date.now(), paneID: "%1" },
  ],
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useUpdateInstallState.setState(IDLE_UPDATE_INSTALL);
  bridge.projects = [];
  bridge.install.mockReset().mockImplementation(
    () => new Promise<void>((resolve, reject) => (settleInstall = { resolve, reject })),
  );
  bridge.cancel.mockReset().mockResolvedValue(true);
  bridge.scheduled.mockReset().mockResolvedValue(null);
  bridge.cancelScheduled.mockReset().mockResolvedValue(true);
  bridge.notes.mockReset().mockResolvedValue({ releases: [], complete: true });
  bridge.survives.mockReset().mockResolvedValue(false);
  bridge.impact.mockReset().mockResolvedValue(impact());
  bridge.schedule.mockReset().mockResolvedValue({ version: "0.6.16", waiting: "1 agent in api" });
  bridge.info.mockReset();
  useUpdateImpactState.setState({ impact: null });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

describe("useUpdateInstall with the sidebar row", () => {
  it("shows the running version beside the new one", async () => {
    await mount();
    expect(row()?.textContent).toBe("0.6.150.6.16Update");
  });

  it("installs straight away when nothing is running, with progress in the row", async () => {
    await mount();
    await click(row());
    expect(bridge.install).toHaveBeenCalledTimes(1);
    expect(text()).toContain("Downloading 0.6.16");
    expect(button("Cancel update")).toBeDefined();
  });

  it("says it's safe while agents keep running, and installs with a notice", async () => {
    bridge.impact.mockResolvedValue(impact({ keeps: 3 }));
    await mount();
    expect(row()?.textContent).toContain("Safe now · 3 agents keep running");
    await click(row());
    expect(text()).not.toContain("Updating now stops");
    expect(bridge.install).toHaveBeenCalledTimes(1);
    expect(bridge.info).toHaveBeenCalledWith("Updating · 3 agents keep running", expect.anything());
  });

  it("names what would stop, and reviews it before installing", async () => {
    bridge.impact.mockResolvedValue(agentStopsInApi);
    await mount();
    expect(row()?.textContent).toContain("1 agent would stop · api");
    expect(row()?.textContent).toContain("Review");

    await click(row());
    expect(bridge.install).not.toHaveBeenCalled();
    expect(text()).toContain("Updating now stops 1 agent");
    expect(text()).toContain("2 agents keep running through the restart");

    await click(button("Update anyway"));
    expect(bridge.install).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain("Updating now stops");
  });

  it("waits for the work instead when the review says so", async () => {
    bridge.impact.mockResolvedValue(agentStopsInApi);
    await mount();
    await click(row());
    await click(button("Update when done"));
    expect(bridge.install).not.toHaveBeenCalled();
    expect(bridge.schedule).toHaveBeenCalledTimes(1);
    expect(text()).toContain("0.6.16 installs when done");
    expect(text()).toContain("Waiting for 1 agent in api");
  });

  it("only offers to update anyway when what stops is never going to finish", async () => {
    bridge.impact.mockResolvedValue(impact({ stops: [{ project: "api", name: "api", agents: 0, terminals: 1 }] }));
    await mount();
    expect(row()?.textContent).toContain("1 terminal would stop · api");
    await click(row());
    expect(button("Update when done")).toBeUndefined();
    await click(button("Update anyway"));
    expect(bridge.install).toHaveBeenCalledTimes(1);
  });

  it("schedules from the row while an action runs, since the restart would stop it", async () => {
    bridge.impact.mockResolvedValue(testsRunInWeb);
    bridge.projects = [{ ...busyProject(), name: "web", statusEntries: [], actions: [{ name: "test", label: "Run Tests" } as ProjectInfo["actions"][number]] }];
    await mount();
    expect(row()?.textContent).toContain("Waits for Run Tests · then installs");
    expect(row()?.textContent).toContain("Update after");
    await click(row());
    expect(bridge.schedule).toHaveBeenCalledTimes(1);
    expect(bridge.install).not.toHaveBeenCalled();
  });

  it("asks before an update that would stop a running action", async () => {
    bridge.impact.mockResolvedValue(testsRunInWeb);
    function Direct() {
      const update = useUpdateInstall();
      return (
        <>
          <button onClick={update.request}>Install</button>
          {update.dialogs}
        </>
      );
    }
    await act(async () => root.render(<Direct />));
    await click(button("Install"));
    expect(bridge.install).not.toHaveBeenCalled();
    expect(text()).toContain("test is still running");
    await click(button("Update now"));
    expect(bridge.install).toHaveBeenCalledTimes(1);
  });

  it("says so, and installs nothing, when the restart can't be read", async () => {
    bridge.impact.mockRejectedValue(new Error("no"));
    await mount();
    await click(row());
    expect(bridge.install).not.toHaveBeenCalled();
    expect(text()).toContain("Error: no");
  });

  it("does nothing when the review is dismissed", async () => {
    bridge.impact.mockResolvedValue(agentStopsInApi);
    await mount();
    await click(row());
    await click(button("Cancel"));
    expect(bridge.install).not.toHaveBeenCalled();
    expect(bridge.schedule).not.toHaveBeenCalled();
    expect(row()).not.toBeNull();
  });

  it("fills the row as the download progresses, and cancels without an error", async () => {
    await mount();
    await click(row());
    emit("update-status", "downloading");
    emit("update-progress", 40);
    expect(text()).toContain("40%");
    expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("40");

    await click(button("Cancel update"));
    expect(bridge.cancel).toHaveBeenCalledTimes(1);
    expect(text()).toContain("Cancelling...");
    expect(button("Cancel update")).toBeUndefined();

    await act(async () => settleInstall.resolve());
    expect(row()).not.toBeNull();
    expect(text()).not.toContain("Update failed");
  });

  it("offers no cancel once the app is being replaced", async () => {
    await mount();
    await click(row());
    emit("update-status", "installing");
    expect(text()).toContain("Installing 0.6.16");
    expect(button("Cancel update")).toBeUndefined();
  });

  it("keeps going when the cancel came too late", async () => {
    bridge.cancel.mockResolvedValue(false);
    await mount();
    await click(row());
    emit("update-status", "downloading");
    await click(button("Cancel update"));
    expect(text()).toContain("Downloading 0.6.16");
    expect(button("Cancel update")).toBeDefined();
  });

  it("shows an install `lpm update` scheduled, and calls it off", async () => {
    await mount();
    emit("update-scheduled", { version: "0.6.16", waiting: "2 agents in api" });
    expect(text()).toContain("0.6.16 installs when done");
    expect(text()).toContain("Waiting for 2 agents in api");
    expect(document.querySelector('[title^="Installs once these finish"]')?.getAttribute("title")).toBe(
      "Installs once these finish: 2 agents in api",
    );

    await click(button("Cancel scheduled update"));
    expect(bridge.cancelScheduled).toHaveBeenCalledTimes(1);
    emit("update-scheduled", null);
    expect(text()).not.toContain("installs when done");
    expect(row()).not.toBeNull();
  });

  it("picks up an install scheduled before the window loaded", async () => {
    bridge.scheduled.mockResolvedValue({ version: "0.6.16", waiting: "" });
    await mount();
    expect(text()).toContain("0.6.16 installs when done");
    expect(text()).not.toContain("Waiting for");
  });

  it("shows a failed install in the row, with Retry and Dismiss", async () => {
    await mount();
    await click(row());
    await act(async () => settleInstall.reject("download returned status 404"));
    expect(text()).toContain("Update failed");
    expect(text()).toContain("download returned status 404");

    await click(button("Retry"));
    expect(bridge.install).toHaveBeenCalledTimes(2);
    await act(async () => settleInstall.reject("download returned status 404"));

    await click(button("Dismiss"));
    expect(text()).not.toContain("Update failed");
    expect(row()).not.toBeNull();
  });
});
