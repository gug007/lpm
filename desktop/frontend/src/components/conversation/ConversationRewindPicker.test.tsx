// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "../../conversation/types";
import { ConversationRewindPicker } from "./ConversationRewindPicker";

let container: HTMLDivElement;
let root: Root;

const items: ConversationItem[] = [
  { id: "p1", kind: "prompt", text: "Add a cart\nwith a total" },
  { id: "p2", kind: "prompt", text: "/compact" },
  { id: "p3", kind: "prompt", text: "Ship it" },
];

function show(more = false) {
  const onPick = vi.fn();
  const onEarlier = vi.fn();
  act(() =>
    root.render(
      <ConversationRewindPicker
        items={items}
        more={more}
        loadingEarlier={false}
        onEarlier={onEarlier}
        onPick={onPick}
        onClose={() => {}}
      />,
    ),
  );
  return { onPick, onEarlier };
}

const options = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent);
const field = () => document.querySelector<HTMLInputElement>('input[aria-label="Search prompts"]')!;
const key = (name: string) =>
  act(() => {
    field().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ConversationRewindPicker", () => {
  it("lists the prompts Claude can go back to, newest first", () => {
    show();
    expect(options()).toEqual(["Ship itNo code changes since", "Add a cartNo code changes since"]);
  });

  it("rewinds to the one chosen with the keys", () => {
    const { onPick } = show();
    key("ArrowDown");
    key("Enter");
    expect(onPick).toHaveBeenCalledWith(items[0]);
  });

  it("narrows the list to what's searched for", () => {
    show();
    act(() => {
      const input = field();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "cart");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(options()).toEqual(["Add a cartNo code changes since"]);
  });

  it("offers the prompts not loaded yet", () => {
    const { onEarlier } = show(true);
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Show earlier prompts");
    act(() => button?.click());
    expect(onEarlier).toHaveBeenCalled();
  });
});
