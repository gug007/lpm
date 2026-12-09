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
