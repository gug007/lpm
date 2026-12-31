// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ConnectedPeer } from "../../peer/route";

const peers = vi.hoisted(() => ({ connected: [] as ConnectedPeer[] }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../peer/route", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../peer/route")>()),
  watchConnectedPeers: (tell: (list: ConnectedPeer[]) => void) => {
    tell(peers.connected);
    return () => {};
  },
}));

import { cardView, normalizeCardLayout } from "../../boardCardLayout";
import { prefixName } from "../../peer/markers";
import { normalizeRowLayout } from "../../sidebarRowLayout";
import type { ProjectInfo } from "../../types";
import { BoardCardLines } from "./BoardCardLines";

const VIEW = cardView(normalizeCardLayout(null), normalizeRowLayout(null));
const project = (name: string) =>
  ({ name, session: name, root: "/tmp/web", running: false, services: [], allServices: [], actions: [] }) as unknown as ProjectInfo;

let host: HTMLDivElement;
let root: Root;
const show = (name: string, task = "Codex") =>
  act(() =>
    root.render(<BoardCardLines project={project(name)} names={{ task, project: "ml-pipeline", agent: "Codex" }} view={VIEW} />),
  );

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  peers.connected = [{ slug: "a1b2c3d4", alias: "Studio", server: false }];
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("starts with the connected computer, and says nothing on this one's cards", () => {
  show("ml-pipeline");
  expect(host.textContent).toBe("Codex");
  show(prefixName("a1b2c3d4", "ml-pipeline"));
  expect(host.textContent).toBe("Studio·Codex");
});

it("names it even when the card has nothing else to say", () => {
  show(prefixName("a1b2c3d4", "ml-pipeline"), "");
  expect(host.textContent).toBe("Studio");
});

it("cuts only a long name", () => {
  show(prefixName("a1b2c3d4", "web"));
  expect(host.querySelector("[title='Runs on Studio']")!.className).toContain("shrink-0");
  peers.connected = [{ slug: "a1b2c3d4", alias: "The big build machine downstairs", server: true }];
  act(() => root.unmount());
  root = createRoot(host);
  show(prefixName("a1b2c3d4", "web"));
  expect(host.querySelector("[title^='Runs on The big']")!.className).toContain("shrink-[1000]");
});
