// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import type { ProjectInfo, ServiceInfo } from "../types";
import { PortConflictDialog } from "./PortConflictDialog";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
const mocks = vi.hoisted(() => ({ without: vi.fn(async () => {}), resolve: vi.fn(async () => {}) }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  StartWithout: mocks.without,
  ResolvePortConflict: mocks.resolve,
  ListProjects: async () => [],
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (node: ReactNode) => act(() => root.render(node));
const project = (name: string, services: Partial<ServiceInfo>[], over: Partial<ProjectInfo> = {}) =>
  ({ name, running: true, services, allServices: services, profiles: [], actions: [], ...over }) as unknown as ProjectInfo;
const conflict = (port: number, lpmProject: string, description = `lpm project "${lpmProject}"`) => ({
  port,
  service: "web",
  pid: 1,
  process: "node",
  lpmProject,
  description,
});
type Conflict = ReturnType<typeof conflict> & { folder?: string; startedAt?: number };
const ask = (projects: ProjectInfo[], conflicts: Conflict[], projectName = "blog") => {
  act(() =>
    useAppStore.setState({
      projects,
      portConflict: { title: 'Cannot start "web"', conflicts, projectName } as PortConflictPrompt,
    }),
  );
  show(<PortConflictDialog />);
  const buttons = [...document.body.querySelectorAll("button")];
  return { text: document.body.textContent!, confirm: buttons[buttons.length - 1].textContent };
};
afterEach(() => act(() => useAppStore.setState({ projects: [], portConflict: null })));

describe("PortConflictDialog", () => {
  it("says all that stops with a project that holds the port", () => {
    const { text, confirm } = ask(
      [project("saas-app", [{ name: "web" }, { name: "api" }, { name: "worker", exited: true, exitCode: 1 }])],
      [conflict(3000, "saas-app")],
    );
    expect(text).toContain("Stopping it stops all of saas-app: web and api.");
    expect(confirm).toBe("Stop saas-app & start");
  });

  it("names no single project in the button when several hold ports", () => {
    const { text, confirm } = ask(
      [project("shop", [{ name: "web" }]), project("docs", [{ name: "site" }])],
      [conflict(3000, "shop"), conflict(4000, "docs")],
    );
    expect(text).toContain("Stopping it stops all of shop: web.");
    expect(text).toContain("Stopping it stops all of docs: site.");
    expect(confirm).toBe("Stop & start");
  });

  it("says where a program outside lpm runs and for how long, as far as it is known", () => {
    const startedAt = Math.floor(Date.now() / 1000) - 86_400 - 60;
    const old = { ...conflict(3000, "", "node (PID 1)"), folder: "~/code/old-blog", startedAt };
    expect(ask([], [old]).text).toContain("used by node (PID 1)in ~/code/old-blog, up 1 day");
    expect(ask([], [{ ...old, folder: "" }]).text).toContain("used by node (PID 1)up 1 day");
    expect(ask([], [{ ...old, startedAt: 0 }]).text).toContain("used by node (PID 1)in ~/code/old-blogSee all");
  });

  it("leaves a program outside lpm as it was", () => {
    const { text, confirm } = ask([], [conflict(3000, "", "node (PID 1)")]);
    expect(text).not.toContain("Stopping it");
    expect(confirm).toBe("Stop & start");
  });

  it("reads the holder on the computer the start is on", () => {
    const { text } = ask(
      [project("shop", [{ name: "local" }]), project("peer-a1b2c3d4-shop", [{ name: "remote" }], { label: "shop" })],
      [conflict(3000, "shop")],
      "peer-a1b2c3d4-blog",
    );
    expect(text).toContain("all of shop: remote.");
  });

  const startRest = () => [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Start the rest");
  const askRest = (conflicts: Conflict[], services = ["web", "storybook", "stripe-webhooks"]) => {
    act(() =>
      useAppStore.setState({
        projects: [
          project("blog", services.map((name) => ({ name })), { running: false, services: [] }),
          project("saas-app", [{ name: "web" }]),
        ],
        portConflict: { title: "", conflicts, projectName: "blog", rest: { profile: "", services: [] } } as PortConflictPrompt,
      }),
    );
    show(<PortConflictDialog />);
    return document.body.textContent!;
  };

  it("starts the services whose ports are free and leaves the holder alone", async () => {
    const text = askRest([conflict(3000, "saas-app")]);
    expect(text).toContain("Start without web");
    expect(text).toContain("storybook and stripe-webhooks start, and saas-app keeps running.");
    await act(async () => startRest()!.click());
    expect(mocks.without).toHaveBeenCalledWith("blog", "", [], ["web"]);
    expect(mocks.resolve).not.toHaveBeenCalled();
    expect(useAppStore.getState().portConflict).toBeNull();
  });

  it("offers it when nothing says what holds the port, and not when every service is held", () => {
    const unknown = { ...conflict(3000, "", "another process"), pid: 0, process: "" };
    expect(askRest([unknown])).toContain("and what holds port 3000 keeps running.");
    expect(startRest()!.disabled).toBe(false);
    askRest([conflict(3000, "saas-app")], ["web"]);
    expect(startRest()).toBeUndefined();
  });
});
