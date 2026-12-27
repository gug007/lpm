// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConversationPinnedPrompt } from "./ConversationPinnedPrompt";
import type { ListedPrompt } from "./ConversationPromptList";

const onGo = vi.fn();
const onShow = vi.fn();
let host: HTMLDivElement;
let root: Root;

const listed = (n: number): ListedPrompt[] =>
  Array.from({ length: n }, (_, k) => ({ row: `row-${k}`, item: { id: `p${k}`, kind: "prompt", text: `Prompt ${k}`, at: 1_800_000_000_000 + k } }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (prompts: ListedPrompt[], reading = 0) =>
  act(() =>
    root.render(
      <ConversationPinnedPrompt item={prompts[reading].item} zoom={1} steps={prompts.length > 1 ? { before: true, after: true } : undefined} prompts={prompts} onShow={onShow} onStep={() => {}} onGo={onGo} />,
    ),
  );
const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="List your prompts"]');
const open = () => act(() => button()!.click());
const options = () => [...document.querySelectorAll<HTMLElement>('[aria-label="Your prompts"] [role="option"]')];
const said = () => options().map((option) => option.querySelector("span")!.textContent);
const active = () => options().findIndex((option) => option.getAttribute("aria-selected") === "true");
const filter = () => document.querySelector<HTMLInputElement>('[aria-label="Filter prompts"]');
const press = (key: string) =>
  act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

it("lists every prompt in order, opened at the one being read, and goes to the one clicked", () => {
  show(listed(4), 2);
  open();
  expect(said()).toEqual(["Prompt 0", "Prompt 1", "Prompt 2", "Prompt 3"]);
  expect(options().map((option) => option.getAttribute("aria-current"))).toEqual([null, null, "true", null]);
  expect(active()).toBe(2);
  expect(filter()).toBeNull();
  act(() => options()[1].click());
  expect(onGo.mock.calls).toEqual([["row-1"]]);
  expect(onShow).not.toHaveBeenCalled();
  expect(options()).toEqual([]);
});

it("is moved through with the arrows, picked with Enter and shut with Escape", () => {
  show(listed(3), 2);
  open();
  press("ArrowDown");
  expect(active()).toBe(0);
  press("ArrowUp");
  press("ArrowUp");
  expect(active()).toBe(1);
  press("Enter");
  expect(onGo.mock.calls).toEqual([["row-1"]]);
  open();
  press("Escape");
  expect(options()).toEqual([]);
  expect(document.activeElement).toBe(button());
  expect(onGo).toHaveBeenCalledTimes(1);
});

it("has a field to filter more than ten", () => {
  show(listed(12), 11);
  open();
  expect(document.activeElement).toBe(filter());
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(filter(), "prompt 1");
    filter()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(said()).toEqual(["Prompt 1", "Prompt 10", "Prompt 11"]);
  press("ArrowUp");
  press("Enter");
  expect(onGo.mock.calls).toEqual([["row-10"]]);
});

it("isn't there for a single prompt", () => {
  show(listed(1));
  expect(button()).toBeNull();
});
