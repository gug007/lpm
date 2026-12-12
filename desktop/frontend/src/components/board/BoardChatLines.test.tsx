// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useMiniViewScreen", () => ({
  useMiniViewScreen: () => ({ lines: ["Which region?", "1. Frankfurt"], alive: true }),
}));

import { EMPTY_LIST, type ConversationList } from "../../conversation/list";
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
});
