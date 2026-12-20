// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  PeerSyncStatus: vi.fn(),
  PeerSyncRun: vi.fn(),
  PeerSetAutoSync: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => mocks);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import type { PeerClient } from "../../peer/usePeerState";
import { FirstSyncPrompt } from "./FirstSyncPrompt";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STUDIO = {
  slug: "aaaa1111",
  alias: "Studio",
  host: "h",
  port: 1,
  enabled: true,
  connected: true,
  platform: "macos",
  supportsSync: true,
  supportsSync2: true,
  autoSyncOffer: true,
};
const ITEM = { kind: "global", name: "settings.json", direction: "toRemote", localMtime: 1, remoteMtime: 0 };

let container: HTMLDivElement;
let root: Root;

async function show(list: PeerClient[]) {
  await act(async () => root.render(<FirstSyncPrompt peers={list} />));
  await act(async () => {});
}

async function press(text: string) {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  await act(async () => found.click());
}

const shown = () => document.body.textContent ?? "";

beforeEach(() => {
  for (const f of [mocks.PeerSyncStatus, mocks.PeerSyncRun, mocks.PeerSetAutoSync]) f.mockReset();
  mocks.PeerSyncStatus.mockResolvedValue({ items: [ITEM] });
  mocks.PeerSyncRun.mockResolvedValue({ applied: 0, pushed: 1, errors: [] });
  mocks.PeerSetAutoSync.mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("FirstSyncPrompt", () => {
  it("shows what the first sync changes, and keeps the two in sync after it", async () => {
    await show([STUDIO]);
    expect(shown()).toContain("Keep the same config as Studio");
    expect(shown()).toContain("settings.json");
    expect(mocks.PeerSetAutoSync).not.toHaveBeenCalled();

    await press("Sync 1 item");
    expect(mocks.PeerSyncRun).toHaveBeenCalledWith("aaaa1111", [ITEM]);
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledWith("aaaa1111", true);

    await show([{ ...STUDIO, autoSyncOffer: false, autoSync: true, lastSyncAt: 5 }]);
    expect(shown()).toContain("pushed to Studio");
    await press("Done");
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledTimes(1);
  });

  it("turns it off at a no", async () => {
    await show([STUDIO]);
    await press("Not now");
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledWith("aaaa1111", false);
    expect(mocks.PeerSyncRun).not.toHaveBeenCalled();
    expect(shown()).not.toContain("Studio");
  });

  it("asks even when the two already match, and then only keeps them so", async () => {
    mocks.PeerSyncStatus.mockResolvedValue({ items: [] });
    await show([STUDIO]);
    expect(shown()).toContain("already match");
    expect(mocks.PeerSetAutoSync).not.toHaveBeenCalled();

    await press("Keep in sync");
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledTimes(1);
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledWith("aaaa1111", true);
    expect(mocks.PeerSyncRun).not.toHaveBeenCalled();
    expect(shown()).not.toContain("Studio");
  });

  it("leaves two that match out of sync at a no", async () => {
    mocks.PeerSyncStatus.mockResolvedValue({ items: [] });
    await show([STUDIO]);
    await press("Not now");
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledTimes(1);
    expect(mocks.PeerSetAutoSync).toHaveBeenCalledWith("aaaa1111", false);
  });

  it("stays open with why when it couldn't be turned on", async () => {
    mocks.PeerSyncStatus.mockResolvedValue({ items: [] });
    mocks.PeerSetAutoSync.mockRejectedValueOnce("disk full");
    await show([STUDIO]);
    await press("Keep in sync");
    expect(shown()).toContain("disk full");
  });

  it("goes away when the other computer answered", async () => {
    await show([STUDIO]);
    await show([{ ...STUDIO, autoSyncOffer: false, autoSync: true }]);
    expect(shown()).not.toContain("Studio");
    expect(mocks.PeerSetAutoSync).not.toHaveBeenCalled();
  });

  it("asks about one computer at a time", async () => {
    const laptop = { ...STUDIO, slug: "bbbb2222", alias: "Laptop" };
    await show([STUDIO, laptop]);
    expect(shown()).toContain("Studio");
    expect(shown()).not.toContain("Laptop");
    await press("Not now");
    await act(async () => {});
    expect(shown()).toContain("Laptop");
  });

  it("tries a comparison that failed again only once the two reconnect", async () => {
    mocks.PeerSyncStatus.mockRejectedValue("timed out");
    await show([STUDIO]);
    await show([{ ...STUDIO }]);
    expect(mocks.PeerSyncStatus).toHaveBeenCalledTimes(1);

    mocks.PeerSyncStatus.mockResolvedValue({ items: [ITEM] });
    await show([{ ...STUDIO, connected: false }]);
    await show([{ ...STUDIO }]);
    expect(mocks.PeerSyncStatus).toHaveBeenCalledTimes(2);
    expect(shown()).toContain("Studio");
  });

  it("leaves offline computers and answered ones alone", async () => {
    await show([
      { ...STUDIO, slug: "bbbb2222", connected: false },
      { ...STUDIO, slug: "cccc3333", autoSyncOffer: false },
      { ...STUDIO, slug: "dddd4444", supportsSync2: false },
    ]);
    expect(mocks.PeerSyncStatus).not.toHaveBeenCalled();
  });
});
