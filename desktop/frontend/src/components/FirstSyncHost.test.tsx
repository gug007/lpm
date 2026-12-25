// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../peer/usePeerState";

const mocks = vi.hoisted(() => ({
  SyncProjectStart: vi.fn(),
  SyncProjectCancel: vi.fn(async () => {}),
  handlers: new Map<string, (payload: unknown) => void>(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  SyncProjectStart: mocks.SyncProjectStart,
  SyncProjectCancel: mocks.SyncProjectCancel,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (event: string, cb: (payload: unknown) => void) => {
    mocks.handlers.set(event, cb);
    return () => mocks.handlers.delete(event);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));

import { openFirstSync, useFirstSyncs } from "../store/firstSyncs";
import { FirstSyncHost } from "./FirstSyncHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WEB = { remoteName: "web", sourceRoot: "/srv/web", slug: "aaaaaaaa" };
const PEERS = [{ slug: "aaaaaaaa", alias: "Studio" }] as PeerClient[];

let container: HTMLDivElement;
let root: Root;
let started: (id: string) => void;
let refused: (err: string) => void;

const emit = (event: string, payload: object) => act(async () => mocks.handlers.get(event)?.(payload));
const progress = (id: string, phase: string, received = 0, total = 0) =>
  emit("sync-progress", { id, phase, received, total });
const finish = (done: object) => emit("sync-done", { source: WEB, ...done });
const text = () => document.body.textContent ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name);
const press = (name: string) => act(async () => button(name)!.click());
const open = () => act(async () => void openFirstSync(WEB));
const answer = (id: string) => act(async () => started(id));

const render = (speaks = true) => act(async () => root.render(<FirstSyncHost peers={PEERS} speaks={speaks} />));

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.SyncProjectStart.mockImplementation(
    () => new Promise<string>((resolve, reject) => ([started, refused] = [resolve, reject])),
  );
  useFirstSyncs.setState({ syncs: {}, shown: null });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a first sync", () => {
  it.each(["Continue in background", "Close and continue in background"])("goes on after %s", async (name) => {
    await open();
    await answer("run-1");
    await progress("run-1", "transferring", 303, 708);
    expect(text()).toContain("303 B of 708 B");
    expect(text()).toContain("The mark on web in the sidebar shows when it's ready.");
    await press(name);
    expect(text()).toBe("");
    expect(mocks.SyncProjectCancel).not.toHaveBeenCalled();

    await progress("run-1", "transferring", 500, 708);
    await open();
    expect(text()).toContain("500 B of 708 B");
    expect(mocks.SyncProjectStart).toHaveBeenCalledOnce();
  });

  it("goes on after Escape", async () => {
    await open();
    await answer("run-1");
    const inside = button("Cancel sync")!;
    await act(async () => {
      inside.focus();
      inside.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(text()).toBe("");
    expect(mocks.SyncProjectCancel).not.toHaveBeenCalled();
  });

  it("stops on Cancel sync alone, even before the app has named it", async () => {
    await open();
    await press("Cancel sync");
    expect(mocks.SyncProjectCancel).not.toHaveBeenCalled();
    expect(button("Cancelling…")?.disabled).toBe(true);
    await answer("run-1");
    expect(mocks.SyncProjectCancel).toHaveBeenCalledExactlyOnceWith("run-1");
    await finish({ id: "run-1", ok: false });
    expect(text()).toBe("");
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("is heard when it fails with the dialog closed", async () => {
    await open();
    await answer("run-1");
    await press("Continue in background");
    await finish({ id: "run-1", ok: false, error: "peer request timed out" });
    expect(mocks.toast.error).toHaveBeenCalledWith(
      "Couldn't sync web from Studio",
      expect.objectContaining({ description: "Studio took too long to answer." }),
    );
    const { action } = mocks.toast.error.mock.calls[0][1];
    await act(async () => action.onClick());
    expect(mocks.SyncProjectStart).toHaveBeenCalledTimes(2);
    expect(text()).toContain("Making the folder");
  });

  it("says in the open dialog why it failed, and starts over the next time", async () => {
    await open();
    await finish({ id: "other", ok: false, error: "not this one" });
    await finish({ id: "run-1", ok: false, error: "Permission denied" });
    expect(text()).toContain("Making the folder");
    expect(mocks.toast.error).not.toHaveBeenCalled();
    await answer("run-1");
    expect(text()).toContain("Permission denied.");
    expect(mocks.toast.error).toHaveBeenCalledOnce();
    expect(mocks.toast.error.mock.calls[0][1].description).toBe("Not this one.");
    await press("Close");
    await open();
    expect(mocks.SyncProjectStart).toHaveBeenCalledTimes(2);
  });

  it("ignores another run's end while its own goes on", async () => {
    await open();
    await answer("run-1");
    await emit("sync-done", { id: "run-2", ok: false, source: { ...WEB, sourceRoot: "/srv/api", remoteName: "api" }, error: "x" });
    expect(text()).toContain("Making the folder");
    expect(mocks.toast.error.mock.calls[0][0]).toBe("Couldn't sync api from Studio");
    await finish({ id: "run-1", ok: false, error: "Out of space" });
    expect(text()).toContain("Out of space.");
    expect(mocks.toast.error).toHaveBeenCalledOnce();
  });

  it("closes and says so when it is through", async () => {
    await open();
    await finish({ id: "run-1", ok: true, project: "web-sync", branch: "main" });
    await answer("run-1");
    expect(text()).toBe("");
    expect(mocks.toast.success).toHaveBeenCalledExactlyOnceWith(
      "Syncing web-sync from Studio on main",
      expect.anything(),
    );
  });

  it("is heard when it couldn't even start", async () => {
    await open();
    await act(async () => refused("peer not connected"));
    expect(text()).toContain("Studio isn't connected right now.");
    await press("Close");
    await open();
    await press("Continue in background");
    await act(async () => refused("peer not connected"));
    expect(mocks.toast.error).toHaveBeenCalledOnce();
  });

  it("shows how far one already running is", async () => {
    await open();
    await progress("run-9", "preparing");
    await answer("run-9");
    expect(text()).toContain("Preparing on Studio");
    await progress("run-9", "waiting");
    expect(text()).toContain("Waiting for Studio");
    expect(text()).toContain("goes on by itself");
  });

  it("says where a folder with someone's work in it went", async () => {
    await open();
    await answer("run-1");
    await press("Cancel sync");
    const folder = { path: "~/Projects/web-sync", trashed: true };
    await finish({ id: "run-1", ok: false, project: "web-sync", folder });
    expect(mocks.toast.info).toHaveBeenCalledExactlyOnceWith("Moved web-sync to the Trash", {
      description: "It may hold work of yours, so it wasn't deleted.",
    });
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("says that a folder which couldn't go to the Trash is still there", async () => {
    const reason = "This host has no Trash, so nothing was removed. Remove it on the host directly.";
    const folder = { path: "~/Projects/web-sync", trashed: false, reason };
    // From "Remove copy", with no run and no dialog of its own.
    await emit("sync-done", { id: "run-7", ok: false, project: "web-sync", folder });
    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith("web-sync's folder is still here", {
      description: `It's at ~/Projects/web-sync. ${reason}`,
    });
  });

  it("is told of in one window only", async () => {
    await render(false);
    await finish({ id: "run-5", ok: false, error: "Out of space", kept: true, project: "web-sync" });
    expect(mocks.toast.error).not.toHaveBeenCalled();
    await render(true);
    await finish({ id: "run-5", ok: false, error: "Out of space", kept: true, project: "web-sync" });
    expect(mocks.toast.error.mock.calls[0][0]).toBe("Couldn't finish setting up web-sync");
  });
});
