// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../../peer/usePeerState";

const mocks = vi.hoisted(() => ({ status: vi.fn((): Promise<unknown> => Promise.resolve({ items: [] })) }));

vi.mock("../../../bridge/commands", () => ({ PeerSyncStatus: mocks.status, PeerSetAutoSync: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./SyncPreviewModal", () => ({ SyncPreviewModal: () => null }));

const { SyncSection } = await import("./SyncSection");

const REASON = "Couldn't read /home/deploy/.lpm/projects/api.yml: Permission denied (os error 13)";
const box = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "abcd1234",
  alias: "build-box",
  host: "build-box",
  port: 8766,
  enabled: true,
  connected: true,
  supportsSync: true,
  ...over,
});

let container: HTMLDivElement;
let root: Root;
const show = (peer: PeerClient) => act(async () => root.render(<SyncSection peers={[peer]} />));
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);

beforeEach(() => {
  vi.useFakeTimers();
  mocks.status.mockReset().mockRejectedValue(REASON);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("a comparison that failed", () => {
  it("says why, and compares again on Try again", async () => {
    await show(box());
    expect(container.textContent).toContain("Can't compare");
    expect(container.textContent).toContain(REASON);
    expect(button("Sync now")).toBeUndefined();
    expect(mocks.status).toHaveBeenCalledTimes(1);

    mocks.status.mockResolvedValue({ items: [] });
    await act(async () => button("Try again")!.click());
    expect(mocks.status).toHaveBeenCalledTimes(2);
    expect(button("Checking…")!.disabled).toBe(true);
    await act(async () => vi.advanceTimersByTime(500));
    expect(container.textContent).toContain("In sync");
    expect(container.textContent).not.toContain(REASON);
    expect(button("Sync now")!.disabled).toBe(true);
  });

  it("shows it checked again even when that fails at once", async () => {
    await show(box());
    await act(async () => button("Try again")!.click());
    expect(button("Checking…")).toBeDefined();
    expect(container.textContent).toContain(REASON);
    await act(async () => vi.advanceTimersByTime(500));
    expect(button("Try again")!.disabled).toBe(false);
  });

  it("isn't what an offline or paused host is told", async () => {
    await show(box());
    await show(box({ connected: false }));
    expect(container.textContent).not.toContain(REASON);
    expect(button("Try again")).toBeUndefined();
    await show(box({ enabled: false }));
    expect(container.textContent).toContain("Paused");
  });
});
