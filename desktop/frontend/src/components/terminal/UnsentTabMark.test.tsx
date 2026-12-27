// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { applyRemoteDraft, noteUnsentElsewhere, startComposerDraft } from "../../store/composerDrafts";
import { useTerminalTargets } from "../../store/terminalTargets";
import { UnsentTabMark } from "./UnsentTabMark";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const open = (id: string) =>
  act(() => {
    useTerminalTargets.getState().setProjectTargets("api", [{ id, historyKey: `key-${id}`, label: id, emoji: "" }]);
    root.render(<UnsentTabMark terminalId={id} />);
  });
const marked = () => container.querySelector('[aria-label="Unsent prompt"]') !== null;

it("shows while the tab's input holds text, and goes once it is sent or cleared", () => {
  open("t1");
  expect(marked()).toBe(false);
  act(() => void applyRemoteDraft("t1", "add an example", "key-t1"));
  expect(marked()).toBe(true);
  act(() => void applyRemoteDraft("t1", "", "key-t1"));
  expect(marked()).toBe(false);
});

it("marks text kept from before a restart, until the phone clears it", () => {
  startComposerDraft("key-t2", "half a prompt");
  open("t2");
  expect(marked()).toBe(true);
  act(() => void applyRemoteDraft("t2", "", "key-t2"));
  expect(marked()).toBe(false);
});

it("leaves out what is typed for the terminal on another computer", () => {
  noteUnsentElsewhere("t3", "studio", true);
  open("t3");
  expect(marked()).toBe(false);
});
