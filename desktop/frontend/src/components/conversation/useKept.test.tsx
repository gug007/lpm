// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ConversationKeptContext, useKept } from "./useKept";

function Fold({ id, initial }: { id?: string; initial?: boolean }) {
  const [open, setOpen] = useKept(id, initial);
  return (
    <button type="button" onClick={() => setOpen(!open)}>
      {open ? "open" : "shut"}
    </button>
  );
}

let host: HTMLDivElement;
let root: Root;
const shown = () => host.querySelector("button")?.textContent;
const toggle = () => act(() => host.querySelector("button")!.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => act(() => root.unmount()));

it("opens as the reader left it when its row is drawn again", () => {
  const kept = new Map<string, boolean>();
  const draw = (fold: boolean) =>
    act(() => root.render(<ConversationKeptContext.Provider value={kept}>{fold && <Fold id="work:p1" />}</ConversationKeptContext.Provider>));
  draw(true);
  toggle();
  draw(false);
  draw(true);
  expect(shown()).toBe("open");
});

it("starts as asked until the reader picks, and keeps a new key apart", () => {
  const kept = new Map<string, boolean>();
  const draw = (id: string, initial: boolean) =>
    act(() => root.render(<ConversationKeptContext.Provider value={kept}><Fold id={id} initial={initial} /></ConversationKeptContext.Provider>));
  draw("step:s1", false);
  expect(shown()).toBe("shut");
  draw("step:s1:failed", true);
  expect(shown()).toBe("open");
  toggle();
  draw("step:s1:failed", true);
  expect(shown()).toBe("shut");
});

it("holds its own state outside a conversation", () => {
  act(() => root.render(<Fold />));
  toggle();
  expect(shown()).toBe("open");
});
