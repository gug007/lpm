// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PromptItem } from "../../conversation/types";
import { ConversationPinnedPrompt } from "./ConversationPinnedPrompt";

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

it("names the turn's prompt in its own words on one line, and goes back to it", () => {
  const onShow = vi.fn();
  const item: PromptItem = {
    id: "p1",
    kind: "prompt",
    text: "> The handler throws after the response is sent\n\nFix it and\nadd a test",
  };
  act(() => root.render(<ConversationPinnedPrompt item={item} zoom={1} onShow={onShow} />));
  const button = host.querySelector("button")!;
  expect(button.textContent).toBe("Fix it and add a test");
  act(() => button.click());
  expect(onShow).toHaveBeenCalled();
});
