// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Todo } from "../../conversation/types";
import { ConversationPlan } from "./ConversationPlan";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const list = (...states: Todo["state"][]): Todo[] => states.map((state, i) => ({ text: `Step ${i + 1}`, state }));
const toggle = () => container.querySelector<HTMLButtonElement>("button[aria-expanded]");

describe("ConversationPlan", () => {
  it("shows every item while some are left", () => {
    act(() => root.render(<ConversationPlan id="d" todos={list("done", "active", "pending")} />));
    expect(container.textContent).toContain("1 of 3 done");
    expect(container.querySelectorAll("li")).toHaveLength(3);
    expect(toggle()).toBeNull();
  });

  it("folds a list with every item done to its line, which opens to the items", () => {
    act(() => root.render(<ConversationPlan id="d" todos={list("done", "done")} />));
    expect(container.textContent).toBe("Plan2 of 2 done");
    expect(toggle()?.getAttribute("aria-expanded")).toBe("false");
    act(() => toggle()?.click());
    expect(toggle()?.getAttribute("aria-expanded")).toBe("true");
    expect([...container.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Step 1", "Step 2"]);
  });

  it("cuts a long list under the live turn to what's done, the current item, the next two and how many are left", () => {
    const plan = (id: string, done: number) =>
      list(...Array.from({ length: 12 }, (_, i): Todo["state"] => (i < done ? "done" : i === done ? "active" : "pending")));
    const kept = new KeptFolds();
    const draw = (id: string, done: number, turn = "p1") =>
      act(() =>
        root.render(
          <ConversationKeptContext.Provider value={kept}>
            <ConversationPlan id={id} todos={plan(id, done)} turn={turn} />
          </ConversationKeptContext.Provider>,
        ),
      );
    const items = () => [...container.querySelectorAll("li")].map((li) => li.textContent);
    draw("a", 6);
    expect(container.textContent).toContain("6 of 12 done");
    expect(container.querySelector("p")?.textContent).toBe("6 done");
    expect(items()).toEqual(["Step 7", "Step 8", "Step 9"]);
    expect(toggle()?.textContent).toBe("3 more after these · Show all 12");

    act(() => toggle()?.click());
    expect(items()).toHaveLength(12);
    draw("b", 7);
    expect(items()).toHaveLength(12);
    expect(toggle()?.textContent).toBe("Show less");
    draw("c", 0, "p2");
    expect(container.querySelector("p")).toBeNull();
    expect(items()).toEqual(["Step 1", "Step 2", "Step 3"]);
    draw("d", 10, "p2");
    expect(items()).toEqual(["Step 11", "Step 12"]);
    expect(toggle()?.textContent).toBe("Show all 12");
  });

  it("shows six items whole, and a long list left behind by a turn that ended", () => {
    act(() => root.render(<ConversationPlan id="d" turn="p1" todos={list("done", "active", "pending", "pending", "pending", "pending")} />));
    expect(container.querySelectorAll("li")).toHaveLength(6);
    expect(toggle()).toBeNull();
    act(() => root.render(<ConversationPlan id="d" todos={list("done", "active", "pending", "pending", "pending", "pending", "pending")} />));
    expect(container.querySelectorAll("li")).toHaveLength(7);
  });

  it("keeps it open by its entry, so the finished turn's row opens as the pinned list was", () => {
    const kept = new KeptFolds();
    const draw = (id: string) => (
      <ConversationKeptContext.Provider value={kept}>
        <ConversationPlan id={id} todos={list("done")} />
      </ConversationKeptContext.Provider>
    );
    act(() => root.render(draw("d")));
    act(() => toggle()?.click());
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(draw("d")));
    expect(container.querySelectorAll("li")).toHaveLength(1);
    act(() => root.render(draw("other")));
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });
});
