// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useHeldTop } from "./useHeldTop";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STILL = { offset: { x: 0, y: 0 }, dragging: false };
let host: HTMLDivElement;
let root: Root;
// Where the box is on screen: what a browser's layout would answer.
let box = { top: 190, height: 520 };

function Dialog({ open, drag }: { open: boolean; drag: typeof STILL }) {
  const ref = useRef<HTMLDivElement>(null);
  const held = useHeldTop(ref, open, drag);
  if (!open) return null;
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el) el.getBoundingClientRect = () => ({ ...box }) as DOMRect;
      }}
      data-box
      onPointerDownCapture={held.hold}
      style={held.style}
    />
  );
}

const render = (open = true, drag = STILL) => act(() => root.render(<Dialog open={open} drag={drag} />));
const style = () => {
  const { marginTop } = host.querySelector<HTMLElement>("[data-box]")!.style;
  return { top: marginTop, room: host.querySelector<HTMLElement>("[data-box]")!.style.getPropertyValue("--modal-room") };
};
const press = () =>
  act(() => void host.querySelector("[data-box]")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
const resize = (height: number) =>
  act(() => {
    window.innerHeight = height;
    window.dispatchEvent(new Event("resize"));
  });

beforeEach(() => {
  box = { top: 190, height: 520 };
  window.innerHeight = 900;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("useHeldTop", () => {
  it("stays centered until the first press, then keeps the top edge there", () => {
    render();
    expect(style()).toEqual({ top: "", room: "" });
    press();
    expect(style()).toEqual({ top: "190px", room: "698px" });
    box.height = 640;
    press();
    expect(style().top).toBe("190px");
  });

  it("is centered again the next time it opens", () => {
    render();
    press();
    render(false);
    render();
    expect(style().top).toBe("");
  });

  it("moves up only as far as a shorter window needs, and stays put in a taller one", () => {
    render();
    press();
    resize(700);
    expect(style()).toEqual({ top: "168px", room: "520px" });
    box.top = 168;
    resize(400);
    expect(style()).toEqual({ top: "12px", room: "376px" });
    box = { top: 12, height: 376 };
    resize(900);
    expect(style()).toEqual({ top: "12px", room: "876px" });
  });

  it("leaves room below where it was dragged to, not while it's still moving", () => {
    render();
    press();
    render(true, { offset: { x: 0, y: -100 }, dragging: true });
    expect(style()).toEqual({ top: "190px", room: "698px" });
    render(true, { offset: { x: 0, y: -100 }, dragging: false });
    expect(style()).toEqual({ top: "190px", room: "798px" });
  });
});
