// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { projectComments, useReviewComments } from "../../store/reviewComments";
import { DiffCommentForm } from "./DiffCommentForm";

const done: (() => void)[] = [];
afterEach(() => done.splice(0).forEach((undo) => undo()));

async function form() {
  const id = useReviewComments.getState().start("p", { path: "auth.ts", side: "new", line: 21, code: "x" });
  useReviewComments.getState().type(id, "このへんすうめい");
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () =>
    root.render(<DiffCommentForm project="p" id={id} draft="このへんすうめい" label="line 21" saved={false} />),
  );
  done.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  return document.querySelector("textarea")!;
}

describe("DiffCommentForm", () => {
  beforeEach(() => useReviewComments.setState({ byProject: {}, drafts: {} }));

  it("keeps the comment when Esc only closes the word's choices", async () => {
    const field = await form();
    act(() => {
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, isComposing: true }));
    });
    expect(projectComments("p")).toHaveLength(1);
  });

  it("lets the comment go on Esc, and keeps that Esc from a dialog around the diff", async () => {
    const field = await form();
    const heard: string[] = [];
    const listen = (e: KeyboardEvent) => heard.push(e.key);
    document.addEventListener("keydown", listen);
    done.push(() => document.removeEventListener("keydown", listen));
    act(() => {
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(projectComments("p")).toEqual([]);
    expect(heard).toEqual([]);
  });
});
