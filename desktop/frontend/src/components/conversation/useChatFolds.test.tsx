// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { ConversationItem } from "../../conversation/types";
import { KeptFolds } from "./keptFolds";
import { useChatFolds } from "./useChatFolds";
import { ConversationKeptContext, useKept } from "./useKept";

function Fold({ id }: { id: string }) {
  const [open, setOpen] = useKept(id);
  return (
    <button type="button" onClick={() => setOpen(!open)}>
      {open ? "open" : "shut"}
    </button>
  );
}

function Chat({ kept, items }: { kept: KeptFolds; items: ConversationItem[] }) {
  useChatFolds(kept, items, true);
  return (
    <ConversationKeptContext.Provider value={kept}>
      <Fold id="step:t1" />
    </ConversationKeptContext.Provider>
  );
}

let host: HTMLDivElement;
let root: Root;
const shown = () => host.querySelector("button")?.textContent;
const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });
const reply = (id: string): ConversationItem => ({ id, kind: "text", text: id });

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

it("shuts what was opened in earlier turns when a new prompt goes in", () => {
  const kept = new KeptFolds();
  const draw = (items: ConversationItem[]) => act(() => root.render(<Chat kept={kept} items={items} />));
  draw([prompt("p1"), reply("r1")]);
  act(() => host.querySelector("button")!.click());
  draw([prompt("p1"), reply("r1"), reply("r2")]);
  expect(shown()).toBe("open");
  draw([prompt("p1"), reply("r1"), reply("r2"), prompt("p2")]);
  expect(shown()).toBe("shut");
});

it("leaves the folds as they are when the chat first loads, or loads earlier turns", () => {
  const kept = new KeptFolds();
  const draw = (items: ConversationItem[]) => act(() => root.render(<Chat kept={kept} items={items} />));
  draw([]);
  draw([prompt("p2"), reply("r2")]);
  act(() => host.querySelector("button")!.click());
  draw([prompt("p1"), reply("r1"), prompt("p2"), reply("r2")]);
  expect(shown()).toBe("open");
});

it("shuts every fold on ⌥⌘X", () => {
  const kept = new KeptFolds();
  act(() => root.render(<Chat kept={kept} items={[prompt("p1")]} />));
  act(() => host.querySelector("button")!.click());
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "x", code: "KeyX", metaKey: true, altKey: true }));
  });
  expect(shown()).toBe("shut");
});
