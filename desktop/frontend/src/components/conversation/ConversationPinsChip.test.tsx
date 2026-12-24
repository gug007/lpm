// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlacedPin } from "../../conversation/chatPins";
import { ConversationPinsChip } from "./ConversationPinsChip";
import type { ChatPins } from "./useChatPins";

const placed: PlacedPin[] = [
  { pin: { id: "a", label: "Plan", preview: "Retry each chunk." }, row: "a" },
  { pin: { id: "b", label: "Three risks" }, row: "b" },
];

let host: HTMLDivElement;
let root: Root;
const pins = (over: Partial<ChatPins> = {}): ChatPins => ({
  placed,
  pinned: new Set(),
  arrived: undefined,
  finding: null,
  goTo: vi.fn(),
  unpin: vi.fn(),
  toggle: undefined,
  ...over,
});
const show = (value: ChatPins) => act(() => root.render(<ConversationPinsChip pins={value} />));
const chip = () => host.querySelector<HTMLButtonElement>('[title="Pinned messages"]')!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  host.className = "conversation-surface";
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("counts the pins, and says when one is being found", () => {
  show(pins());
  expect(chip().textContent).toBe("2 pins");
  show(pins({ placed: placed.slice(0, 1), finding: "a" }));
  expect(chip().textContent).toBe("1 pin");
  expect(host.querySelector('[aria-label="Finding the message"]')).not.toBeNull();
});

it("lists every pin, to go to or unpin", () => {
  const value = pins();
  show(value);
  act(() => chip().click());
  const unpins = host.querySelectorAll<HTMLButtonElement>('[aria-label="Unpin"]');
  expect(unpins).toHaveLength(2);
  act(() => unpins[1].click());
  expect(value.unpin).toHaveBeenCalledWith("b");
  const row = [...host.querySelectorAll("button")].find((b) => b.textContent === "Plan")!;
  act(() => row.click());
  expect(value.goTo).toHaveBeenCalledWith("a");
  expect(host.querySelector('[aria-label="Unpin"]')).toBeNull();
});
