// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FollowState } from "../followApi";

const mocks = vi.hoisted(() => ({
  showSetUp: vi.fn(),
  followResume: vi.fn(async () => {}),
  followStop: vi.fn(async () => {}),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../firstSyncOf", () => ({ showSetUp: mocks.showSetUp }));
vi.mock("../followApi", async (original) => ({
  ...(await original<typeof import("../followApi")>()),
  followResume: mocks.followResume,
  followStop: mocks.followStop,
}));

import { FollowIndicator } from "./FollowIndicator";
import { SyncedBar } from "./SyncedBar";
import { SyncTooltipCard } from "./SyncTooltipCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SETTING_UP = {
  project: "web-sync",
  slug: "aaaaaaaa",
  sourceRoot: "/srv/web",
  lastSyncedAt: 0,
  files: 0,
  syncing: false,
} as FollowState;
const WAITING = { ...SETTING_UP, lastError: "that computer is not connected" };
const STOPPED = { ...SETTING_UP, paused: "out of space" };
const WHOLE = { ...SETTING_UP, lastSyncedAt: Date.now(), files: 3 };

let container: HTMLDivElement;
let root: Root;
const open = vi.fn();

const render = (node: React.ReactNode) => act(async () => root.render(node));
const bar = (follow: FollowState) => render(<SyncedBar follow={follow} macName="Studio" />);
const mark = (follow: FollowState) => render(<FollowIndicator follow={follow} macName="Studio" onOpen={open} />);
const card = (follow: FollowState) => render(<SyncTooltipCard follow={follow} macName="Studio" canOpen />);
const text = () => container.textContent ?? "";
const names = () => [...container.querySelectorAll("button")].map((b) => b.textContent);
const press = (name: string) =>
  act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === name)!.click());

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a whole copy", () => {
  const AWAY = { ...WHOLE, lastSyncedAt: Date.now() - 26 * 3600e3, lastError: "that computer is not connected" };

  it("says up front that edits here are replaced, unless syncing is paused", async () => {
    await bar(WHOLE);
    expect(text()).toContain("just now · 3 files");
    expect(text()).toContain("Edits here are replaced");
    await bar({ ...WHOLE, paused: "you paused it" });
    expect(text()).not.toContain("Edits here are replaced");
  });

  it("keeps saying how old it is while updates don't come", async () => {
    await bar(AWAY);
    expect(text()).toContain("Last updated 1d ago·not connected");
    expect(names()).toContain("Retry now");
    await card(AWAY);
    expect(text()).toContain("Waiting for Studio");
    expect(text()).toContain("Last updated 1d ago · not connected");
    await bar({ ...AWAY, lastError: "the disk is full" });
    expect(text()).toContain("Last updated 1d ago·the disk is full");
  });
});

describe("a copy whose first sync isn't through", () => {
  it("never reads as a whole one above its terminals", async () => {
    await bar(SETTING_UP);
    expect(text()).toContain("Not all files are here yet.");
    expect(names()).toEqual(["Show progress", "Cancel sync"]);
    await press("Show progress");
    expect(mocks.showSetUp).toHaveBeenCalledWith(SETTING_UP);

    await bar(WAITING);
    expect(text()).toContain("Waiting for Studio.");
    await press("Cancel sync");
    expect(mocks.followStop).toHaveBeenCalledWith("web-sync");

    await bar(STOPPED);
    expect(text()).toContain("Not finished, so files are missing. Out of space.");
    expect(names()).toEqual(["Try again", "Remove copy"]);
    await press("Try again");
    expect(mocks.followResume).toHaveBeenCalledWith("web-sync");

    await bar(WHOLE);
    expect(text()).toContain("Mirror of Studio");
  });

  it("opens its dialog from the mark, and the copy once it is through", async () => {
    await mark(SETTING_UP);
    const button = () => container.querySelector("button")!;
    expect(button().getAttribute("aria-label")).toBe(
      "Setting up the copy of this project from Studio. Show how far it is",
    );
    await act(async () => button().click());
    expect(mocks.showSetUp).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();

    await mark(STOPPED);
    expect(button().getAttribute("aria-label")).toContain("isn't finished");
    await act(async () => button().click());
    expect(open).toHaveBeenCalledOnce();
  });

  it("isn't offered to run until it is whole", async () => {
    for (const follow of [SETTING_UP, WAITING, STOPPED]) {
      await card(follow);
      expect(text()).not.toContain("Run it on");
    }
    await card(WAITING);
    expect(text()).toContain("Studio isn't connected right now.");
    await card(WHOLE);
    expect(text()).toContain("Run it on");
  });
});
