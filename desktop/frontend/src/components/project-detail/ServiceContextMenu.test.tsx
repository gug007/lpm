// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../../store/app";
import type { ProjectInfo, ServiceInfo } from "../../types";
import { ServiceContextMenu } from "./ServiceContextMenu";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  DetectServicePorts: async () => [],
}));

let host: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const onLeave = vi.fn();
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

const project = (started: Partial<ServiceInfo>[], over: Partial<ProjectInfo> = {}) =>
  ({ name: "shop", running: started.length > 0, services: started, allServices: started, ...over }) as unknown as ProjectInfo;
const open = async (p: ProjectInfo, service = "api") => {
  await act(async () =>
    root.render(
      <ServiceContextMenu x={0} y={0} project={p} service={service} onEdit={() => {}} onDelete={() => {}} onClose={onClose} onLeave={onLeave} />,
    ),
  );
  return [...host.querySelectorAll("button")].map((b) => b.textContent).filter(Boolean);
};
const press = (label: string) =>
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

describe("ServiceContextMenu", () => {
  it("offers a running service's tab items before Edit and Delete", async () => {
    const items = await open(project([{ name: "api", port: 3001 }]));
    expect(items.at(0)).toMatch(/^Open in .*:3001$/);
    expect(items.slice(-4)).toEqual(["Copy URL", "Restart service", "Edit service", "Delete service"]);
  });

  it("has nothing to open for one without a port, or over SSH", async () => {
    const plain = ["Restart service", "Edit service", "Delete service"];
    expect(await open(project([{ name: "api", port: 0 }]))).toEqual(plain);
    expect(await open(project([{ name: "api", port: 3001 }], { isRemote: true }))).toEqual(plain);
  });

  it("keeps the two items it has for one that isn't running", async () => {
    const two = ["Edit service", "Delete service"];
    expect(await open(project([{ name: "web", port: 3000 }]))).toEqual(two);
    expect(await open(project([{ name: "api", port: 3001, exited: true }]))).toEqual(two);
  });

  it("restarts that service and leaves the Start menu open", async () => {
    const restart = vi.fn(async () => {});
    useAppStore.setState({ restartService: restart });
    await open(project([{ name: "api", port: 3001 }]));
    press("Restart service");
    expect(restart).toHaveBeenCalledWith("shop", "api");
    expect(onClose).toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    press("Edit service");
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
