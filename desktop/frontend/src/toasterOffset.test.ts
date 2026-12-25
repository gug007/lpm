// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { toastFloor } from "./toasterOffset";

const VIEWPORT = { width: 1440, height: 900 };

function floor(top: number, left: number, right: number, height = 40): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("data-toast-floor", "");
  el.getBoundingClientRect = () =>
    ({ top, left, right, bottom: top + height, width: right - left, height }) as DOMRect;
  document.body.appendChild(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("toastFloor", () => {
  it("sits just above the footer row", () => {
    floor(856, 260, 1440, 44);
    expect(toastFloor(12, document, VIEWPORT)).toBe(44 + 12);
  });

  it("clears a composer under the toast column", () => {
    floor(856, 260, 1440, 44);
    floor(780, 260, 1440, 76);
    expect(toastFloor(12, document, VIEWPORT)).toBe(120 + 12);
  });

  it("ignores a composer in a pane left of the toast column", () => {
    floor(856, 260, 1440, 44);
    floor(700, 260, 700, 156);
    expect(toastFloor(12, document, VIEWPORT)).toBe(44 + 12);
  });

  it("clears the mini views in the corner", () => {
    floor(856, 260, 1440, 44);
    floor(780, 260, 1440, 76);
    floor(520, 1104, 1424, 232);
    expect(toastFloor(12, document, VIEWPORT)).toBe(900 - 520 + 12);
  });

  it("clears a card that waits for an answer, only where it's under the toast", () => {
    floor(856, 260, 1440, 44);
    const cards = document.body.appendChild(document.createElement("div"));
    cards.setAttribute("data-toast-floors", "");
    const card = floor(550, 420, 1020, 300);
    card.removeAttribute("data-toast-floor");
    cards.appendChild(card);
    expect(toastFloor(12, document, VIEWPORT)).toBe(44 + 12);
    expect(toastFloor(12, document, { width: 1200, height: 900 })).toBe(900 - 550 + 12);
  });

  it("makes way for a dialog's buttons only when it would lie on them", () => {
    floor(856, 260, 1440, 44);
    const buttons = floor(470, 420, 900, 36);
    buttons.removeAttribute("data-toast-floor");
    buttons.setAttribute("data-toast-clear", "");
    expect(toastFloor(12, document, { width: 1000, height: 900 })).toBe(44 + 12);
    floor(640, 260, 1440, 216);
    expect(toastFloor(12, document, { width: 1000, height: 900 })).toBe(900 - 470 + 12);
    expect(toastFloor(12, document, VIEWPORT)).toBe(900 - 640 + 12);
  });

  it("keeps a toast on screen when the floor reaches the window top", () => {
    floor(856, 260, 1440, 44);
    floor(40, 1104, 1424, 668);
    expect(toastFloor(12, document, VIEWPORT)).toBe(900 - 160);
  });

  it("skips hidden elements and falls back to the window edge", () => {
    floor(0, 0, 0, 0);
    expect(toastFloor(12, document, VIEWPORT)).toBe(12);
  });
});
