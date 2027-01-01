// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentBrowserInfo } from "../../sites";

const FOLDER = "/Users/dev/.lpm/chrome-extension";
const mocks = vi.hoisted(() => ({
  copy: vi.fn((..._args: unknown[]) => Promise.resolve()),
  reveal: vi.fn((..._args: unknown[]) => Promise.resolve()),
  acted: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => ({
  AgentBrowserAct: (_project: string, action: string) => {
    mocks.acted(action);
    return Promise.resolve({
      ok: true,
      myChrome: { connected: false, browser: null, extension: FOLDER },
    });
  },
  SetClipboardText: mocks.copy,
  RevealInFinder: mocks.reveal,
}));

import { AgentBrowserSection } from "./AgentBrowserSection";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.acted.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith(label),
  );
const click = (label: string) => act(async () => button(label)!.click());

const show = (project: string, connected: boolean) =>
  draw(project, {
    ok: true,
    mode: "my-chrome",
    myChrome: { connected, browser: connected ? "Chrome/158" : null },
  });

const agents = (connected: number, more: Partial<AgentBrowserInfo> = {}) =>
  draw("storefront", { ok: true, mode: "lpm", running: true, connected, ...more });

async function draw(project: string, info: AgentBrowserInfo) {
  await act(async () => {
    root.render(
      <AgentBrowserSection
        project={project}
        name="storefront"
        family={[]}
        info={info}
        onChanged={() => {}}
      />,
    );
  });
}

describe("setting up the Chrome extension", () => {
  it("copies the address and the whole path, and goes once it connects", async () => {
    await show("storefront", false);
    await click("Set up the extension");
    expect(document.querySelectorAll("ol > li")).toHaveLength(3);
    expect(document.body.textContent).toContain(
      "Pick this folder: ~/.lpm/chrome-extension",
    );
    await click("Copy address");
    expect(mocks.copy).toHaveBeenLastCalledWith("chrome://extensions");
    expect(button("Copied")).toBeDefined();
    await click("Copy path");
    expect(mocks.copy).toHaveBeenLastCalledWith(FOLDER);
    await click("Show in");
    expect(mocks.reveal).toHaveBeenCalledWith(FOLDER);

    await show("storefront", true);
    expect(document.querySelector("ol")).toBeNull();
    await show("storefront", false);
    expect(document.querySelector("ol")).toBeNull();
  });

  it("doesn't offer to show a folder that's on another computer", async () => {
    await show("peer-ab12cd34-web", false);
    await click("Set up the extension");
    expect(button("Copy path")).toBeDefined();
    expect(button("Show in")).toBeUndefined();
    expect(document.body.textContent).toContain(
      "its Chrome and this folder are there",
    );
  });
});

describe("closing a browser agents are using", () => {
  const asked = () => document.querySelector("h3.text-base")?.parentElement?.textContent ?? "";

  it("asks first, and Cancel changes nothing", async () => {
    await agents(2);
    await click("Close");
    expect(asked()).toContain("Close storefront's agent browser?");
    expect(asked()).toContain(
      "2 agents are using it. Their pages close in the middle of what they're doing. Sign-ins stay for next time.",
    );
    expect(document.activeElement?.textContent).toBe("Cancel");
    await click("Cancel");
    expect(mocks.acted).not.toHaveBeenCalled();
    await click("Close");
    await click("Close browser");
    expect(mocks.acted.mock.calls).toEqual([["stop"]]);
  });

  it("closes at once with nobody on it", async () => {
    await agents(0, { keptOpen: true });
    await click("Close");
    expect(mocks.acted.mock.calls).toEqual([["stop"]]);
  });

  it("keeps up with who's on it while it asks", async () => {
    await agents(2);
    await click("Close");
    await agents(1);
    expect(asked()).toContain("1 agent is using it. Its pages close in the middle of what it's doing.");
    await agents(0);
    expect(asked()).toContain("Sign-ins stay for next time.");
    expect(asked()).not.toMatch(/agents? (is|are)/);
    await agents(0, { running: false });
    expect(button("Close browser")).toBeUndefined();
  });

  it("says so before clearing its data too", async () => {
    await agents(1);
    await click("Clear browser data");
    expect(asked()).toContain("1 agent is using it.");
    await agents(0);
    expect(asked()).not.toContain("is using it");
    expect(asked()).toContain("deletes its profile");
  });
});
