// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  start: vi.fn(async (_root: string) => {}),
  peers: (_connected: { slug: string }[]) => {},
}));
vi.mock("../../bridge/commands", () => ({ StartWatchingProject: h.start, StopWatchingProject: async () => {} }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../mirror", () => ({ REALM: { id: "main" } }));
vi.mock("../peer/route", () => ({
  watchConnectedPeers: (cb: typeof h.peers) => {
    h.peers = cb;
    return () => {};
  },
}));

const { useProjectWatcher } = await import("./useProjectWatcher");
const { useGitChanged } = await import("./useGitChanged");

const PEER = "/@peer-aabbccdd/Users/g/api";
const seen = vi.fn();
const looksItself = vi.fn();
let root: Root;

function Window({ open, view = open }: { open: string; view?: string }) {
  useProjectWatcher(open);
  useGitChanged(view, seen);
  useGitChanged(view, looksItself, true, { catchUp: false });
  return null;
}
const show = (open: string, view?: string) => act(async () => root.render(<Window open={open} view={view} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
  vi.clearAllMocks();
});
afterEach(() => act(async () => root.unmount()));

it("has a project's views look again when the window comes back to it", async () => {
  await show("/web", "/web");
  expect(seen).not.toHaveBeenCalled();
  await show("/api", "/web");
  expect(seen).not.toHaveBeenCalled();
  await show("/web", "/web");
  expect(seen.mock.calls).toEqual([[null]]);
  expect(looksItself).not.toHaveBeenCalled();
});

it("watches a paired computer's project again once it is connected again", async () => {
  await show(PEER);
  await act(async () => h.peers([{ slug: "aabbccdd" }]));
  expect(h.start).toHaveBeenCalledTimes(1);

  await act(async () => h.peers([]));
  expect(h.start).toHaveBeenCalledTimes(1);
  await act(async () => h.peers([{ slug: "aabbccdd" }]));
  expect(h.start).toHaveBeenCalledTimes(2);
  expect(seen.mock.calls).toEqual([[null]]);
});
