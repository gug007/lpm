// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sessions = vi.hoisted(() => new Map<string, { term: { element: HTMLElement } }>());
const placeCaretAtEnd = vi.hoisted(() => vi.fn());
vi.mock("../components/InteractivePane", () => ({ interactiveSessions: sessions }));
vi.mock("../components/composerEditor", () => ({ placeCaretAtEnd }));

import { openToReply } from "../store/composerDrafts";
import { useAgentAskFocus } from "./useAgentAskFocus";

let container: HTMLDivElement;
let root: Root;
let terminal: HTMLTextAreaElement;

interface HarnessProps {
  asking: boolean;
  shown?: boolean;
  focusOnMount?: boolean;
  drafting?: boolean;
}

function Harness({ asking, shown = true, focusOnMount = false, drafting = false }: HarnessProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  useAgentAskFocus({ terminalId: "t1", asking, shown, drafting, input, focusTerminal: () => terminal.focus() });
  return <textarea ref={input} autoFocus={focusOnMount} />;
}

function render(props: HarnessProps) {
  act(() => {
    root.render(<Harness {...props} />);
  });
}

const inputEl = () => container.querySelector("textarea")!;

function type(key: string) {
  inputEl().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  const termHost = document.createElement("div");
  terminal = document.createElement("textarea");
  termHost.appendChild(terminal);
  document.body.appendChild(termHost);
  sessions.set("t1", { term: { element: termHost } });
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  sessions.clear();
  placeCaretAtEnd.mockClear();
  vi.useRealTimers();
});

describe("useAgentAskFocus", () => {
  it("moves focus from the input to the terminal when the agent asks, and back when it moves on", () => {
    render({ asking: false });
    inputEl().focus();
    render({ asking: true });
    expect(document.activeElement).toBe(terminal);
    render({ asking: false });
    expect(document.activeElement).toBe(inputEl());
    expect(placeCaretAtEnd).toHaveBeenCalledWith(inputEl());
  });

  it("hands off when the input mounts focused on a terminal already asking", () => {
    render({ asking: true, focusOnMount: true });
    expect(document.activeElement).toBe(terminal);
  });

  it("waits for a pause in typing before leaving the input", () => {
    render({ asking: false });
    inputEl().focus();
    type("a");
    render({ asking: true });
    expect(document.activeElement).toBe(inputEl());
    vi.advanceTimersByTime(400);
    type("b");
    vi.advanceTimersByTime(500);
    expect(document.activeElement).toBe(inputEl());
    vi.advanceTimersByTime(400);
    expect(document.activeElement).toBe(terminal);
  });

  it("keeps focus in an input holding a message being written", () => {
    render({ asking: false, drafting: true });
    inputEl().focus();
    render({ asking: true, drafting: true });
    expect(document.activeElement).toBe(inputEl());
  });

  it("stops waiting to hand off once the user starts a message", () => {
    render({ asking: false });
    inputEl().focus();
    type("a");
    render({ asking: true });
    render({ asking: true, drafting: true });
    vi.advanceTimersByTime(1000);
    expect(document.activeElement).toBe(inputEl());
  });

  it("leaves focus that is somewhere else alone", () => {
    const elsewhere = document.createElement("input");
    document.body.appendChild(elsewhere);
    render({ asking: false });
    elsewhere.focus();
    render({ asking: true });
    expect(document.activeElement).toBe(elsewhere);
    render({ asking: false });
    expect(document.activeElement).toBe(elsewhere);
  });

  it("doesn't pull focus back when the user left the terminal for the input", () => {
    render({ asking: false });
    inputEl().focus();
    render({ asking: true });
    inputEl().focus();
    render({ asking: false });
    expect(document.activeElement).toBe(inputEl());
  });

  it("does nothing while the input is off screen", () => {
    render({ asking: false, shown: false });
    inputEl().focus();
    render({ asking: true, shown: false });
    expect(document.activeElement).toBe(inputEl());
  });

  it("leaves the input the focus in a tab opened to reply", () => {
    openToReply("t1");
    render({ asking: true, focusOnMount: true });
    expect(document.activeElement).toBe(inputEl());
    vi.advanceTimersByTime(60_000);
    render({ asking: false });
    render({ asking: true });
    expect(document.activeElement).toBe(terminal);
  });
});
