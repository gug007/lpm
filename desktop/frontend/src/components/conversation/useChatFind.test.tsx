// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  isMac: true,
}));
vi.mock("../ui/blockingDialog", () => ({ blockingDialogOpen: () => false }));
vi.mock("../../conversation/findHighlights", () => ({ matchRanges: () => [], setFindHighlights: () => {} }));

import { useChatFind } from "./useChatFind";

const noop = () => {};
const scroller = createRef<HTMLDivElement>();
const place = createRef<null>();

function Chat({ enabled }: { enabled: boolean }) {
  const { find } = useChatFind(scroller, null, place, noop, enabled);
  return (
    <>
      <div ref={scroller} tabIndex={-1} data-at="chat" />
      <p data-open={find.open} />
      <div data-composer-box>
        <div data-text-scope="" data-at="box" />
      </div>
      <div data-text-scope="" data-at="field" />
    </>
  );
}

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

function pressed(at: string, mods: KeyboardEventInit, enabled = true) {
  act(() => root.render(<Chat key={Math.random()} enabled={enabled} />));
  const event = new KeyboardEvent("keydown", { key: "f", code: "KeyF", bubbles: true, cancelable: true, ...mods });
  act(() => void container.querySelector(`[data-at=${at}]`)!.dispatchEvent(event));
  const open = container.querySelector("p")!.dataset.open === "true";
  expect(event.defaultPrevented).toBe(open);
  return open;
}

describe("useChatFind", () => {
  it("opens from the chat and from the message box", () => {
    expect(pressed("chat", { metaKey: true })).toBe(true);
    expect(pressed("box", { metaKey: true })).toBe(true);
  });

  it("leaves the message box its ⌃F, and another field its ⌘F", () => {
    expect(pressed("box", { ctrlKey: true })).toBe(false);
    expect(pressed("field", { metaKey: true })).toBe(false);
    expect(pressed("chat", { metaKey: true }, false)).toBe(false);
  });
});
