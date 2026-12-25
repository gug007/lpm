// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  SyncProjectStart: vi.fn(),
  SyncProjectCancel: vi.fn(async () => {}),
  handlers: new Map<string, (payload: unknown) => void>(),
}));
vi.mock("../../bridge/commands", () => mocks);
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (event: string, cb: (payload: unknown) => void) => {
    mocks.handlers.set(event, cb);
    return () => mocks.handlers.delete(event);
  },
}));

import { SyncSetupModal } from "./SyncSetupModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let started: () => void;
const onClose = vi.fn();

beforeEach(async () => {
  onClose.mockReset();
  mocks.SyncProjectStart.mockReset();
  mocks.SyncProjectCancel.mockClear();
  mocks.SyncProjectStart.mockReturnValue(new Promise<void>((resolve) => (started = resolve)));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <SyncSetupModal remoteName="web" sourceRoot="/srv/web" slug="s1" macName="Studio" onClose={onClose} />,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const finish = (done: object) => act(async () => mocks.handlers.get("sync-done")?.(done));
const text = () => document.body.textContent ?? "";
const run = (): string => mocks.SyncProjectStart.mock.calls[0][0];
const press = (label: string) =>
  act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === label)?.click());

describe("a first sync", () => {
  it("says why it failed, also before the start is answered", async () => {
    await finish({ id: "other", ok: false, error: "not this one" });
    expect(text()).toContain("Making the folder");
    await finish({ id: run(), ok: false, error: "Permission denied" });
    expect(text()).toContain("Permission denied");
    expect(text()).not.toContain("Making the folder");
    press("Close");
    expect(onClose).toHaveBeenCalled();
  });

  it("closes once when it's done before the start is answered", async () => {
    await finish({ id: run(), ok: true, project: "web-sync" });
    await act(async () => started());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stops the run when it's cancelled before the start is answered", async () => {
    press("Cancel");
    expect(mocks.SyncProjectCancel).toHaveBeenCalledWith(run());
    await finish({ id: run(), ok: false });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("ignores another run's end while its own goes on", async () => {
    await act(async () => started());
    await finish({ id: "run-2", ok: false, error: "not this one" });
    expect(text()).toContain("Making the folder");
    await finish({ id: run(), ok: false, error: "Out of space" });
    expect(text()).toContain("Out of space");
  });
});
