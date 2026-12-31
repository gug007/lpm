// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { alphaOf, openPopups } from "./popupBoxes";

type Rect = [x: number, y: number, width: number, height: number];

function add(parent: Element, style: string, [x, y, width, height]: Rect = [0, 0, 0, 0]): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("style", style);
  el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
  parent.append(el);
  return el;
}

const CARD = "position: fixed; background-color: rgb(20, 20, 20); border-radius: 8px";
const at = () => openPopups([]).boxes.map((b) => [b.x, b.y, b.width, b.height]);

afterEach(() => document.body.replaceChildren());

describe("openPopups", () => {
  it("reads a portaled menu, not the app's own tree", () => {
    add(document.body, "background-color: red", [0, 0, 900, 600]).id = "root";
    add(document.body, CARD, [100, 50, 200, 120]);
    expect(openPopups([]).boxes).toEqual([{ x: 100, y: 50, width: 200, height: 120, radius: 8 }]);
  });

  it("looks through a wrapper that draws nothing", () => {
    const wrapper = add(document.body, "position: fixed", [0, 0, 900, 600]);
    add(wrapper, CARD, [10, 10, 80, 40]);
    add(wrapper, CARD, [10, 60, 80, 40]);
    expect(at()).toEqual([
      [10, 10, 80, 40],
      [10, 60, 80, 40],
    ]);
  });

  it("adds a submenu that reaches past its menu, and nothing inside it", () => {
    const menu = add(document.body, CARD, [100, 50, 200, 120]);
    const row = add(menu, "position: relative", [100, 60, 200, 24]);
    add(row, "background-color: blue", [104, 62, 190, 20]);
    add(row, `${CARD}; position: absolute`, [300, 60, 150, 90]);
    expect(at()).toEqual([
      [100, 50, 200, 120],
      [300, 60, 150, 90],
    ]);
  });

  it("leaves out rows scrolled out of a list, and a tooltip's arrow", () => {
    const list = add(document.body, `${CARD}; overflow: auto`, [100, 50, 200, 120]);
    add(list, "background-color: blue", [100, 400, 200, 24]);
    const tip = add(document.body, CARD, [400, 50, 90, 30]);
    add(tip, "position: absolute; background-color: red", [440, 78, 10, 10]).setAttribute("aria-hidden", "true");
    expect(at()).toEqual([
      [100, 50, 200, 120],
      [400, 50, 90, 30],
    ]);
  });

  it("skips what isn't showing", () => {
    add(document.body, `${CARD}; display: none`, [1, 1, 50, 50]);
    add(document.body, `${CARD}; opacity: 0`, [1, 1, 50, 50]);
    add(document.body, `${CARD}; visibility: hidden`, [1, 1, 50, 50]);
    add(document.body, CARD, [0, 0, 1, 1]);
    expect(at()).toEqual([]);
  });

  it("still watches a popup that starts out transparent", () => {
    const menu = add(document.body, CARD, [100, 50, 200, 120]);
    const submenu = add(menu, `${CARD}; position: absolute; opacity: 0`, [300, 60, 150, 90]);
    const { boxes, drawn } = openPopups([]);
    expect(boxes).toHaveLength(1);
    expect(drawn).toContain(submenu);
  });

  it("still watches a menu inside the app that starts out transparent", () => {
    const root = add(document.body, "", [0, 0, 900, 600]);
    root.id = "root";
    const menu = add(root, `${CARD}; position: fixed; opacity: 0`, [100, 50, 200, 120]);
    expect(openPopups([menu])).toMatchObject({ boxes: [], drawn: [menu] });
    menu.style.opacity = "1";
    expect(openPopups([menu]).boxes).toHaveLength(1);
  });

  it("reads a dialog as one box and how much its backdrop darkens", () => {
    const overlay = add(document.body, "position: fixed", [0, 0, 900, 600]);
    add(overlay, "position: absolute; background-color: rgba(0, 0, 0, 0.5)", [0, 0, 900, 600]).dataset.modalBackdrop = "";
    const content = add(overlay, "position: relative", [200, 100, 400, 300]);
    content.dataset.modalBox = "";
    const card = add(content, "background-color: rgb(30, 30, 30); border-radius: 16px", [200, 100, 400, 300]);
    add(card, "position: absolute; background-color: red", [0, 0, 900, 600]);
    const { boxes, dim } = openPopups([]);
    expect(boxes).toEqual([{ x: 200, y: 100, width: 400, height: 300, radius: 16 }]);
    expect(dim).toBe(0.5);
  });

  it("finds what hangs from a button in the app, but not the button", () => {
    const root = add(document.body, "");
    root.id = "root";
    const holder = add(root, "position: relative; background-color: red", [10, 10, 60, 24]);
    add(holder, "background-color: blue", [10, 10, 60, 24]);
    add(holder, `${CARD}; position: absolute`, [10, 40, 180, 100]);
    expect(openPopups([holder, null]).boxes).toEqual([{ x: 10, y: 40, width: 180, height: 100, radius: 8 }]);
  });

  it("counts a popup found both ways once", () => {
    const menu = add(document.body, CARD, [100, 50, 200, 120]);
    expect(openPopups([menu]).boxes).toHaveLength(1);
  });
});

describe("alphaOf", () => {
  it("reads each way a color is written", () => {
    expect(alphaOf("rgba(0, 0, 0, 0.4)")).toBe(0.4);
    expect(alphaOf("rgba(0, 0, 0, 0)")).toBe(0);
    expect(alphaOf("oklab(0 0 0 / 0.5)")).toBe(0.5);
    expect(alphaOf("rgb(0 0 0 / 30%)")).toBe(0.3);
    expect(alphaOf("rgb(1, 2, 3)")).toBe(1);
    expect(alphaOf("transparent")).toBe(0);
    expect(alphaOf("")).toBe(0);
  });
});
