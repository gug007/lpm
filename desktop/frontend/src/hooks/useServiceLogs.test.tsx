// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  watch: vi.fn(),
  unwatch: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  get: vi.fn(),
  listeners: new Map<string, (payload: unknown) => void>(),
  peers: null as null | ((peers: { slug: string }[]) => void),
}));

vi.mock("../../bridge/commands", () => ({
  WatchServiceLogs: mocks.watch,
  UnwatchServiceLogs: mocks.unwatch,
  StartLogStreaming: mocks.start,
  StopLogStreaming: mocks.stop,
  GetServiceLogs: mocks.get,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    mocks.listeners.set(name, cb);
    return () => mocks.listeners.delete(name);
  },
}));
vi.mock("../peer/route", () => ({
  watchConnectedPeers: (cb: (peers: { slug: string }[]) => void) => {
    mocks.peers = cb;
    return () => (mocks.peers = null);
  },
}));

import { useServiceLogs } from "./useServiceLogs";

const PEER = "peer-abcd1234-api";
const services = ["web", "worker"];
let container: HTMLDivElement;
let root: Root;
let shown: string[] = [];

function Probe({ project, visible }: { project: string; visible: boolean }) {
  shown = useServiceLogs(project, services, visible);
  return null;
}

const render = (project: string, visible = true) => act(() => root.render(<Probe project={project} visible={visible} />));

beforeEach(() => {
  vi.useFakeTimers();
  for (const fn of [mocks.watch, mocks.unwatch, mocks.start, mocks.stop, mocks.get]) {
    fn.mockReset();
    fn.mockResolvedValue(undefined);
  }
  mocks.listeners.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("useServiceLogs", () => {
  it("watches a paired computer's logs and shows each pane it pushes", async () => {
    await render(PEER);
    expect(mocks.watch).toHaveBeenCalledWith(PEER, "main");
    expect(mocks.get).not.toHaveBeenCalled();
    act(() => mocks.listeners.get("log-update")?.({ project: PEER, pane: 1, content: "ready" }));
    act(() => mocks.listeners.get("log-update")?.({ project: "peer-abcd1234-web", pane: 0, content: "other" }));
    expect(shown).toEqual(["", "ready"]);
    vi.advanceTimersByTime(5000);
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("asks an older paired computer every second instead", async () => {
    mocks.watch.mockRejectedValue("Command watch_service_logs not found");
    mocks.get.mockImplementation((_p: string, pane: number) => Promise.resolve(`log ${pane}`));
    await render(PEER);
    await act(async () => {});
    expect(mocks.get).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(mocks.get).toHaveBeenCalledTimes(4);
    expect(shown).toEqual(["log 0", "log 1"]);
  });

  it("stops while the project is off screen and starts again on return", async () => {
    await render(PEER);
    await render(PEER, false);
    expect(mocks.unwatch).toHaveBeenCalledWith(PEER, "main");
    await render(PEER, true);
    expect(mocks.watch).toHaveBeenCalledTimes(2);
  });

  it("watches again once the paired computer is back", async () => {
    await render(PEER);
    act(() => mocks.peers?.([]));
    act(() => mocks.peers?.([{ slug: "abcd1234" }]));
    expect(mocks.watch).toHaveBeenCalledTimes(2);
  });

  it("asks to watch again after a failure that isn't an older computer, instead of polling", async () => {
    mocks.watch.mockRejectedValueOnce("peer request timed out");
    await render(PEER);
    await act(async () => {});
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.watch).toHaveBeenCalledTimes(2);
  });

  it("waits for the project to be back on screen before asking again", async () => {
    mocks.watch.mockRejectedValueOnce("peer request timed out");
    await render(PEER);
    await act(async () => {});
    await render(PEER, false);
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.watch).toHaveBeenCalledTimes(1);
    await render(PEER, true);
    expect(mocks.watch).toHaveBeenCalledTimes(2);
  });

  it("watches a computer that was updated while it was away, and stops asking every second", async () => {
    mocks.watch.mockRejectedValueOnce("Command watch_service_logs not found");
    await render(PEER);
    await act(async () => {});
    act(() => mocks.peers?.([]));
    await act(async () => mocks.peers?.([{ slug: "abcd1234" }]));
    const asked = mocks.get.mock.calls.length;
    await act(async () => vi.advanceTimersByTime(5000));
    expect(mocks.watch).toHaveBeenCalledTimes(2);
    expect(mocks.get).toHaveBeenCalledTimes(asked);
  });

  it("streams this computer's own project the way it always has", async () => {
    await render("api");
    expect(mocks.start).toHaveBeenCalledWith("api", "main");
    expect(mocks.watch).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(mocks.stop).toHaveBeenCalledWith("api", "main");
    root = createRoot(container);
  });
});
