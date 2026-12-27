// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PromptItem } from "../../conversation/types";
import { ConversationPinnedPrompt } from "./ConversationPinnedPrompt";

let host: HTMLDivElement;
let root: Root;
const item: PromptItem = {
  id: "p1",
  kind: "prompt",
  text: "> The handler throws after the response is sent\n\nFix it and\nadd a test",
};
const onShow = vi.fn();
const onStep = vi.fn();
const onGo = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  onShow.mockClear();
  onStep.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (props: Partial<ComponentProps<typeof ConversationPinnedPrompt>> = {}) =>
  act(() => root.render(<ConversationPinnedPrompt item={item} zoom={1} prompts={[]} onShow={onShow} onStep={onStep} onGo={onGo} {...props} />));
const step = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

it("names the turn's prompt in its own words on one line, and goes back to it", () => {
  show();
  const button = host.querySelector("button")!;
  expect(button.textContent).toBe("Fix it and add a test");
  act(() => button.click());
  expect(onShow).toHaveBeenCalled();
});

it("steps to the prompt before or after, where there is one, and names the keys", () => {
  show({ steps: { before: true, after: false } });
  expect(step("Previous prompt").title).toMatch(/^Previous prompt \(.+\)$/);
  act(() => step("Previous prompt").click());
  expect(onStep).toHaveBeenCalledWith(-1);
  expect(step("Next prompt").disabled).toBe(true);
});
