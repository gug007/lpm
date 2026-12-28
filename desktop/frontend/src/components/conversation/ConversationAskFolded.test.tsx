// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConversationAskFolded } from "./ConversationAskFolded";

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

const said = (dialog: { folded?: number; unlisted?: number }) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<ConversationAskFolded dialog={dialog} />));
  const atOnce = host.textContent;
  act(() => void vi.advanceTimersByTime(1500));
  const then = host.textContent;
  act(() => root.unmount());
  return [atOnce, then];
};

it("says what the terminal has no room for, once it had time to grow", () => {
  expect(said({ folded: 6 })).toEqual(["", "The start is cut off: 6 more lines above."]);
  expect(said({ unlisted: 1 })).toEqual(["", "1 more answer is in the terminal."]);
  expect(said({ folded: 1, unlisted: 3 })).toEqual([
    "",
    "The start is cut off: 1 more line above. 3 more answers are in the terminal.",
  ]);
  expect(said({})).toEqual(["", ""]);
});
