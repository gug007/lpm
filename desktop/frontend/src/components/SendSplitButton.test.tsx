// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enterHint } from "../shortcutHints";
import { videoSubjects } from "../videoSubjects";
import { SendSplitButton, type SendSplitButtonProps } from "./SendSplitButton";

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
  document.body.innerHTML = "";
});

function render(props: Partial<SendSplitButtonProps> = {}) {
  act(() =>
    root.render(<SendSplitButton disabled busy={false} onSend={() => {}} onSaveDraft={() => {}} answer="video" {...props} />),
  );
  const [face, caret] = Array.from(host.querySelectorAll("button"));
  return { face, caret };
}

const items = videoSubjects({ gitRepo: true, changed: 2, appRunning: false });

describe("SendSplitButton with video on and an empty field", () => {
  it("stays greyed out without subjects, as for any empty prompt", () => {
    const { face, caret } = render();
    expect(face.disabled).toBe(true);
    expect(caret.disabled).toBe(true);
    expect(face.textContent).toBe("Send for a video");
  });

  it("asks for a recap, and its menu lists what else a video can be about", () => {
    const onSend = vi.fn();
    const onPick = vi.fn();
    const { face, caret } = render({ onSend, subjects: { items, onPick } });
    expect(face.disabled).toBe(false);
    expect(face.textContent).toBe("Recap as video");
    act(() => face.click());
    expect(onSend).toHaveBeenCalledOnce();

    act(() => caret.click());
    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menu] button"));
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("What you just did"),
      expect.stringContaining("My changes"),
      expect.stringContaining("Last commit"),
      expect.stringContaining("This project"),
    ]);
    expect(document.body.textContent).not.toContain("Save as draft");
    act(() => rows[1].click());
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "changes" }));
    expect(document.querySelector("[role=menu]")).toBeNull();
  });
});

describe("Send without scrolling", () => {
  const item = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menu] button")).find((b) =>
      b.textContent?.includes("Send without scrolling"),
    );

  it("is in the menu where the prompt goes to a chat, with its keys", () => {
    const onSendInPlace = vi.fn();
    const { caret } = render({ disabled: false, answer: null, onSendInPlace });
    act(() => caret.click());
    expect(item()?.textContent).toContain(enterHint({ meta: true, shift: true }));
    act(() => item()!.click());
    expect(onSendInPlace).toHaveBeenCalledOnce();
    expect(document.querySelector("[role=menu]")).toBeNull();
  });

  it("isn't offered with no chat to keep in place", () => {
    const { caret } = render({ disabled: false, answer: null });
    act(() => caret.click());
    expect(document.querySelector("[role=menu]")).not.toBeNull();
    expect(item()).toBeUndefined();
  });
});
