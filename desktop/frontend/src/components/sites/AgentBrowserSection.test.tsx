// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentBrowserInfo } from "../../sites";

const FOLDER = "/Users/dev/.lpm/chrome-extension";
const mocks = vi.hoisted(() => ({
  copy: vi.fn((..._args: unknown[]) => Promise.resolve()),
  reveal: vi.fn((..._args: unknown[]) => Promise.resolve()),
}));
vi.mock("../../../bridge/commands", () => ({
  AgentBrowserAct: () =>
    Promise.resolve({
      ok: true,
      myChrome: { connected: false, browser: null, extension: FOLDER },
    }),
  SetClipboardText: mocks.copy,
  RevealInFinder: mocks.reveal,
}));

import { AgentBrowserSection } from "./AgentBrowserSection";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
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

async function show(project: string, connected: boolean) {
  const info: AgentBrowserInfo = {
    ok: true,
    mode: "my-chrome",
    myChrome: { connected, browser: connected ? "Chrome/158" : null },
  };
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
