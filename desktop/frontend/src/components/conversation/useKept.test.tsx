// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext, useKept } from "./useKept";

function Fold({ id }: { id?: string }) {
  const [open, setOpen] = useKept(id);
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
  const kept = new KeptFolds();
  const draw = (fold: boolean) =>
    act(() => root.render(<ConversationKeptContext.Provider value={kept}>{fold && <Fold id="work:p1" />}</ConversationKeptContext.Provider>));
  draw(true);
  toggle();
  draw(false);
  draw(true);
  expect(shown()).toBe("open");
});

it("starts shut until the reader picks, and keeps a new key apart", () => {
  const kept = new KeptFolds();
  const draw = (id: string) =>
    act(() => root.render(<ConversationKeptContext.Provider value={kept}><Fold id={id} /></ConversationKeptContext.Provider>));
  draw("step:s1");
  expect(shown()).toBe("shut");
  toggle();
  draw("step:s2");
  expect(shown()).toBe("shut");
  draw("step:s1");
  expect(shown()).toBe("open");
});

it("holds its own state outside a conversation", () => {
  act(() => root.render(<Fold />));
  toggle();
  expect(shown()).toBe("open");
});

it("shuts the folds drawn all at once, but a prompt being edited", () => {
  const kept = new KeptFolds();
  const draw = () =>
    act(() =>
      root.render(
        <ConversationKeptContext.Provider value={kept}>
          <Fold id="step:s1" />
          <Fold id="edit:p1" />
        </ConversationKeptContext.Provider>,
      ),
    );
  draw();
  act(() => host.querySelectorAll("button").forEach((b) => b.click()));
  expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["open", "open"]);
  expect(kept.anyOpen()).toBe(true);
  act(() => kept.shut());
  expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["shut", "open"]);
  expect(kept.anyOpen()).toBe(false);
  act(() => host.querySelector("button")!.click());
  expect(shown()).toBe("open");
});
