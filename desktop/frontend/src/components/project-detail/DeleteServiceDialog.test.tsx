// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectInfo, ServiceInfo } from "../../types";
import { DeleteServiceDialog } from "./DeleteServiceDialog";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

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
const service = (name: string, over: Partial<ServiceInfo> = {}) => ({ name, cmd: "", port: 0, ...over }) as ServiceInfo;
const profiles = [
  { name: "full", services: ["web", "api"] },
  { name: "backend", services: ["api", "worker"] },
  { name: "solo", services: ["api"] },
  { name: "site", services: ["web"] },
];
const dialog = (over: Partial<ProjectInfo>, name = "api") => {
  show(
    <DeleteServiceDialog
      project={{ name: "shop", running: false, services: [], profiles, ...over } as unknown as ProjectInfo}
      service={service(name)}
      deleting={false}
      onCancel={() => {}}
      onConfirm={() => {}}
    />,
  );
  return document.body.textContent!;
};

describe("DeleteServiceDialog", () => {
  it("stops a running service, and names the profiles it leaves", () => {
    const text = dialog({ running: true, services: [service("api"), service("web")] });
    expect(text).toContain("api is running. This stops it and removes it from this project's config.");
    expect(text).toContain("The full and backend profiles will start without it.");
    expect(text).toContain("The solo profile will have no services left.");
    expect(text).toContain("Stop and delete");
  });

  it("only deletes one that isn't running", () => {
    for (const over of [
      {},
      { running: true, services: [service("web")] },
      { running: true, services: [service("api", { exited: true, exitCode: 1 })] },
    ]) {
      const text = dialog(over);
      expect(text).toContain("Remove api from this project's config.");
      expect(text).not.toContain("Stop and delete");
    }
  });

  it("says nothing of profiles when none lists it", () => {
    expect(dialog({}, "cron")).not.toContain("profile");
  });
});
