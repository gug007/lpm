// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import type { ProjectInfo, ServiceInfo } from "../types";
import { PortConflictDialog } from "./PortConflictDialog";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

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
const ask = (projects: ProjectInfo[], conflicts: ReturnType<typeof conflict>[], projectName = "blog") => {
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
});
