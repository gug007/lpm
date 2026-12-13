// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import type { ProjectInfo, ServiceInfo } from "../types";
import { PortConflictOwnPorts } from "./PortConflictOwnPorts";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const service = (name: string, cmd: string, port: number) => ({ name, cmd, port }) as ServiceInfo;

function projects(webCmd: string): ProjectInfo[] {
  const allServices = [service("web", webCmd, 3000), service("worker", "node worker.js", 0)];
  return [
    { name: "shop", allServices, services: allServices, profiles: [], actions: [] } as unknown as ProjectInfo,
    { name: "shop-a1", parentName: "shop", allServices, services: allServices, profiles: [], actions: [] } as unknown as ProjectInfo,
  ];
}

const prompt: PortConflictPrompt = {
  title: 'Cannot start "shop-a1"',
  projectName: "shop-a1",
  conflicts: [{ port: 3000, service: "web", lpmProject: "shop", pid: 1, description: 'lpm project "shop"' }],
  recheck: async () => [],
} as PortConflictPrompt;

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
  useAppStore.setState({ projects: [] });
});

function render(webCmd: string) {
  useAppStore.setState({ projects: projects(webCmd) });
  act(() => root.render(<PortConflictOwnPorts prompt={prompt} />));
}

const offer = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Use own ports & start");

describe("PortConflictOwnPorts", () => {
  it("offers own ports when the conflicting service reads $PORT", () => {
    render("npm run dev -- --port $PORT");
    expect(offer()).toBeTruthy();
  });

  it("explains instead of offering own ports when the command names the port itself", () => {
    render("python3 -m http.server 3000");
    expect(offer()).toBeUndefined();
    expect(host.textContent).toContain("web's command says 3000");
    expect(host.textContent).toContain("$PORT");
  });
});
