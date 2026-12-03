// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const bringIntoView = vi.fn(() => true);
vi.mock("../conversation/bringIntoView", () => ({ bringIntoView }));
vi.mock("../hooks/usePrefersReducedMotion", () => ({ prefersReducedMotion: () => false }));

const { backToReading, followReading, useLostReading } = await import("./followReading");

const word = () => document.createRange();

// happy-dom leaves a wheel's modifier keys out, which a pinch carries.
const pinch = () => Object.defineProperty(new WheelEvent("wheel", { deltaY: 40 }), "ctrlKey", { value: true });

describe("followReading", () => {
  let scroller: HTMLDivElement;
  beforeEach(() => {
    bringIntoView.mockClear();
    useLostReading.setState({ lost: null });
    scroller = document.createElement("div");
    document.body.append(scroller);
  });

  it("keeps the word in view while nothing but the reading scrolls", () => {
    const follow = followReading(scroller);
    follow.to(word());
    scroller.dispatchEvent(new Event("scroll"));
    follow.to(word());
    expect(bringIntoView).toHaveBeenCalledTimes(2);
    expect(useLostReading.getState().lost).toBeNull();
    follow.stop();
  });

  it("leaves a reader who scrolled where they are and offers the way back", () => {
    const follow = followReading(scroller);
    follow.to(word());
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: 40 }));
    const last = word();
    follow.to(last);
    expect(bringIntoView).toHaveBeenCalledTimes(1);
    const lost = useLostReading.getState().lost;
    expect(lost?.scroller).toBe(scroller);

    lost?.back();
    expect(bringIntoView).toHaveBeenLastCalledWith(scroller, last, true);
    expect(useLostReading.getState().lost).toBeNull();
    follow.to(word());
    expect(bringIntoView).toHaveBeenCalledTimes(3);
    follow.stop();
  });

  it("counts a key or the scrollbar but not a pinch, a sideways scroll or typing", () => {
    const follow = followReading(scroller);
    const field = document.createElement("textarea");
    scroller.append(field);
    scroller.dispatchEvent(pinch());
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaX: 40 }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(useLostReading.getState().lost).toBeNull();

    scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "PageUp" }));
    expect(useLostReading.getState().lost).not.toBeNull();
    useLostReading.getState().lost?.back();
    scroller.dispatchEvent(new Event("pointerdown"));
    expect(useLostReading.getState().lost).not.toBeNull();
    follow.stop();
  });

  it("stays put once the offer is closed, until shown the word again", () => {
    const follow = followReading(scroller);
    scroller.dispatchEvent(new Event("touchmove"));
    useLostReading.getState().lost?.dismiss();
    expect(useLostReading.getState().lost).toBeNull();
    follow.to(word());
    expect(bringIntoView).not.toHaveBeenCalled();

    expect(backToReading()).toBe(true);
    follow.to(word());
    expect(bringIntoView).toHaveBeenCalledTimes(2);
    follow.stop();
    expect(backToReading()).toBe(false);
  });

  it("takes the offer away when the reading stops", () => {
    const follow = followReading(scroller);
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: -10 }));
    follow.stop();
    expect(useLostReading.getState().lost).toBeNull();
  });
});
