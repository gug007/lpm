// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { useAnswerClick } from "./useAnswerClick";

const option = (over: Partial<AgentDialogOption> = {}): AgentDialogOption => ({
  key: "1", label: "Blue", description: "", selected: false, typed: false, ...over,
});
const asking = (question: string): AgentDialog => ({ question, details: [], options: [option()] });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | undefined;
let host: HTMLElement;
const picked: string[] = [];

function Answer({ dialog, answer }: { dialog: AgentDialog; answer: AgentDialogOption }) {
  const counts = useAnswerClick(dialog);
  return <button onClick={(e) => counts(e, answer) && picked.push(dialog.question)} />;
}

function show(question: string, answer = option()) {
  if (!root) {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  }
  act(() => root!.render(<Answer dialog={asking(question)} answer={answer} />));
}

const click = (detail: number) =>
  act(() => void host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail })));

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  host.remove();
  picked.length = 0;
});

it("answers one question with a double click, not the one that comes up under it", () => {
  show("Which color?");
  click(1);
  show("Which size?");
  click(2);
  expect(picked).toEqual(["Which color?"]);
  click(1);
  expect(picked).toEqual(["Which color?", "Which size?"]);
});

it("counts every click on a box of the same question", () => {
  const box = option({ checked: false });
  show("Which features?", box);
  click(1);
  click(2);
  show("Which plan?", box);
  click(3);
  expect(picked).toEqual(["Which features?", "Which features?"]);
});

it("answers from the keyboard, whose clicks count none", () => {
  show("Which color?");
  click(0);
  expect(picked).toEqual(["Which color?"]);
});
