// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { askAnswerAbout, askAnswerPlaceholder } from "../store/askAnswer";
import { ComposerAskBanner } from "./ComposerAskBanner";

const own: AgentDialogOption = { key: "3", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" };
const dialog = (question: string, details: string[] = []): AgentDialog => ({
  question,
  details,
  options: [{ key: "1", label: "Red", description: "", selected: true, typed: false }, own],
});

describe("askAnswerAbout", () => {
  it("is the question, or without one the last line the card shows in its place", () => {
    expect(askAnswerAbout(dialog(" Pick a color? "))).toBe("Pick a color?");
    expect(askAnswerAbout(dialog("", ["Colors", "Pick a color", "  "]))).toBe("Pick a color");
    expect(askAnswerAbout(dialog("", []))).toBe("");
  });
});

describe("askAnswerPlaceholder", () => {
  it("says what to write", () => {
    expect(askAnswerPlaceholder("Claude", own)).toBe("Type your own answer…");
    expect(askAnswerPlaceholder("Claude", { ...own, approves: true })).toBe("Tell Claude what to change…");
    expect(askAnswerPlaceholder("Claude", { ...own, checked: false })).toBe("Add your own choice…");
    expect(askAnswerPlaceholder("Claude", { ...own, amends: true, label: "Yes, and tell Claude what to do next" })).toBe(
      "Tell Claude what to do next…",
    );
    expect(askAnswerPlaceholder(null, { ...own, amends: true, label: "No, and tell Claude what to do differently" })).toBe(
      "Tell the agent what to do instead…",
    );
  });
});

describe("ComposerAskBanner", () => {
  let host: HTMLDivElement;
  let root: Root;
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

  const show = (d: AgentDialog, option = own, canSend = true) => {
    const onApprove = vi.fn();
    const onCancel = vi.fn();
    act(() => root.render(<ComposerAskBanner target={{ dialog: d, option }} canSend={canSend} onApprove={onApprove} onCancel={onCancel} />));
    return { onApprove, onCancel };
  };

  it("names what's written and the question it answers, without a dot when there's none", () => {
    show(dialog("", ["Pick a color"]));
    expect(host.textContent).toBe("Your answer · Pick a color");
    show(dialog(""));
    expect(host.textContent).toBe("Your answer");
    show(dialog("Which extras?"), { ...own, checked: false });
    expect(host.textContent).toBe("Your own choice · Which extras?");
    show(dialog("Do you want to proceed?"), { ...own, amends: true, label: "No, and tell Claude what to do differently" });
    expect(host.textContent).toBe("What to do instead · Do you want to proceed?");
  });

  it("gives a plan's feedback a way to approve with it, once there is some", () => {
    const plan = { ...own, label: "Tell Claude what to change", approves: true };
    show(dialog("Would you like to proceed?"), plan, false);
    const approve = [...host.querySelectorAll("button")].find((b) => b.textContent === "Approve with this feedback")!;
    expect(host.textContent).toContain("What to change · Would you like to proceed?");
    expect(approve.disabled).toBe(true);
    const { onApprove, onCancel } = show(dialog("Would you like to proceed?"), plan, true);
    act(() => approve.click());
    expect(onApprove).toHaveBeenCalledTimes(1);
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Don\'t answer here"]')!.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
