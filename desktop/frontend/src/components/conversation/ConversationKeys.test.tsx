// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  isMac: false,
  isLinux: true,
}));

import { ConversationKeys } from "./ConversationKeys";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const capsFor = (does: string) => {
  const row = [...container.querySelectorAll("dl > div")].find((div) => div.querySelector("dd")?.textContent === does);
  return [...(row?.querySelectorAll("kbd") ?? [])].map((kbd) => kbd.textContent);
};

describe("ConversationKeys", () => {
  it("names the agent the tab runs", () => {
    act(() => root.render(<ConversationKeys agent="codex" />));
    expect(container.textContent).toContain("What you ask and what Codex answers shows up here.");
  });

  it("spells the keys out off macOS, one cap per key", () => {
    act(() => root.render(<ConversationKeys agent="claude" />));
    expect(capsFor("Send")).toEqual(["Enter"]);
    expect(capsFor("New line")).toEqual(["Shift", "Enter"]);
    expect(capsFor("Paste a screenshot")).toEqual(["Ctrl", "V"]);
    expect(capsFor("Show the terminal")).toEqual(["Ctrl", "Alt", "Shift", "Y"]);
    expect(capsFor("Quote or resend")).toEqual(["Right-click"]);
  });
});
