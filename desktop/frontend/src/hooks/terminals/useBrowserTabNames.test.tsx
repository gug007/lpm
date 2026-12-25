// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const forward = vi.hoisted(() => vi.fn(async (_slug: string, _port: number) => 51000));
vi.mock("../../../bridge/commands", () => ({ PeerPortForward: forward }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: {} }));
vi.mock("../../store/browserRequest", () => ({ requestProjectBrowser: vi.fn() }));

import type { RunningService } from "../../browserServices";
import { collectTerminals, makeBrowser, makePaneLeaf, type PaneNode } from "../../paneTree";
import { projectAddress } from "../../peer/projectPorts";
import { useBrowserUrls } from "../../store/browserUrls";
import { useBrowserTabNames } from "./useBrowserTabNames";

const treeRef: { current: PaneNode | null } = { current: null };
const applyTree = vi.fn((next: PaneNode | null) => void (treeRef.current = next));
const label = () => collectTerminals(treeRef.current!)[0].label;

let root: Root;

function Host({ project, services }: { project: string; services: RunningService[] }) {
  useBrowserTabNames({ projectName: project, services, treeRef, applyTree });
  return null;
}
const render = (services: RunningService[], project = "shop") =>
  act(async () => root.render(<Host project={project} services={services} />));
const goTo = (url: string) => act(async () => useBrowserUrls.getState().setUrl("b1", url));

beforeEach(() => {
  root = createRoot(document.createElement("div"));
  treeRef.current = makePaneLeaf("p1", [makeBrowser("b1")]);
  applyTree.mockClear();
  useBrowserUrls.setState({ urls: {} });
});
afterEach(() => act(async () => root.unmount()));

describe("useBrowserTabNames", () => {
  it("follows the page, and a service found listening after it opened", async () => {
    await render([]);
    await goTo("http://localhost:3000/");
    expect(label()).toBe("localhost:3000");
    await render([{ name: "web", ports: [3000] }]);
    expect(label()).toBe("web :3000");
    await goTo("https://github.com/");
    expect(label()).toBe("github.com");
  });

  it("does nothing for a page on the same site, or more output from a service", async () => {
    await render([{ name: "web", ports: [3000] }]);
    await goTo("http://localhost:3000/");
    expect(applyTree).toHaveBeenCalledTimes(1);
    await goTo("http://localhost:3000/pricing");
    await render([{ name: "web", ports: [3000] }]);
    expect(applyTree).toHaveBeenCalledTimes(1);
  });

  it("names a connected computer's service, not the tunnel to it", async () => {
    const project = "peer-0a1b2c3d-shop";
    await render([{ name: "web", ports: [3000] }], project);
    const url = await projectAddress(project, "http://localhost:3000/");
    expect(url).toBe("http://localhost:51000/");
    await goTo(url);
    expect(label()).toBe("web :3000");
  });
});
