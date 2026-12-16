// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useMiniViewScreen", () => ({
  useMiniViewScreen: () => ({ lines: ["Which region?", "1. Frankfurt"], alive: true }),
}));

import { EMPTY_LIST, type ConversationList } from "../../conversation/list";
import type { ConversationItem, ToolState } from "../../conversation/types";
import { BoardChatLines } from "./BoardChatLines";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (list: ConversationList, fallbackTerminalId?: string) =>
  act(() => root.render(<BoardChatLines list={list} live fallbackTerminalId={fallbackTerminalId} />));

describe("BoardChatLines", () => {
  it("keeps saying it's loading while the chat loads", () => {
    show(EMPTY_LIST, "t1");
    expect(host.textContent).toBe("Loading chat…");
  });

  it("shows the terminal when the chat can't be read", () => {
    show({ ...EMPTY_LIST, error: "Disconnected" }, "t1");
    expect(host.textContent).toContain("Which region?");
  });

  it("says the chat can't be read when there's no terminal to show", () => {
    show({ ...EMPTY_LIST, error: "Disconnected" });
    expect(host.textContent).toBe("Couldn't read its chat");
  });

  it("colors only a step that's running or failed", () => {
    const step = (id: string, state: ToolState): ConversationItem => ({
      id,
      kind: "tool",
      what: "run",
      verb: "Ran",
      subject: "npm test",
      state,
    });
    show({ ...EMPTY_LIST, loaded: true, items: [step("a", "done"), step("b", "failed"), step("c", "running")] });
    const tone = (label: string) => host.querySelector(`[aria-label="${label}"]`)?.getAttribute("class");
    expect(tone("Done")).toContain("--text-muted");
    expect(tone("Failed")).toContain("--accent-red");
    expect(tone("Running")).toContain("--accent-blue");
  });
});
