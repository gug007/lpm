// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isMac } from "../../platform";
import type { ConversationRowsPlace } from "./ConversationRows";
import { usePromptKeys } from "./usePromptKeys";

let host: HTMLDivElement;
let root: Root;
const toPrompt = vi.fn(() => true);
const place = { current: { toPrompt } as unknown as ConversationRowsPlace };
const typed = vi.fn();

function Chat({ enabled }: { enabled: boolean }) {
  usePromptKeys(place, enabled);
  return <textarea onKeyDown={typed} />;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  toPrompt.mockClear();
  typed.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function press(way: "Up" | "Down") {
  const event = new KeyboardEvent("keydown", {
    ...(isMac
      ? { key: `Arrow${way}`, metaKey: true, altKey: true, shiftKey: true }
      : { key: `Page${way}`, altKey: true }),
    bubbles: true,
    cancelable: true,
  });
  act(() => void host.querySelector("textarea")!.dispatchEvent(event));
  return event;
}

it("steps between prompts from the message box, which never hears the keys", () => {
  act(() => root.render(<Chat enabled />));
  expect(press("Up").defaultPrevented).toBe(true);
  expect(toPrompt).toHaveBeenLastCalledWith(-1);
  press("Down");
  expect(toPrompt).toHaveBeenLastCalledWith(1);
  expect(typed).not.toHaveBeenCalled();
});

it("leaves the keys alone while the chat isn't the one in use", () => {
  act(() => root.render(<Chat enabled={false} />));
  expect(press("Up").defaultPrevented).toBe(false);
  expect(toPrompt).not.toHaveBeenCalled();
  expect(typed).toHaveBeenCalled();
});
