// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import source from "../../../src-tauri/src/browser_pick.js?raw";
import type { BrowserPick } from "./pickPrompt";

interface Script {
  widen: () => void;
  narrow: () => void;
  name: (to: string | null) => void;
  take: () => string | null;
  stop: () => void;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const VIEW = { width: 800, height: 600 };
// The hint, as wide as its text and laid out at the bottom until it moves.
const HINT = { left: 200, width: 400, height: 28 };

let tests = 0;
let script: Script;
let drawn: { box: HTMLElement; label: HTMLElement; hint: HTMLElement };
let under: Element | null;

const rect = ({ left, top, width, height }: Box) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
const lay = (el: Element, box: Box) => {
  el.getBoundingClientRect = () => rect(box);
};
const find = (selector: string) => document.querySelector(selector)!;
const send = (type: string, over: MouseEventInit) =>
  window.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...over }));
const point = (el: Element | null, clientX: number, clientY: number, type = "pointermove") => {
  under = el;
  send(type, { clientX, clientY });
};
const press = (key: string, over: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...over });
  window.dispatchEvent(event);
  return event;
};
const framed = () => (drawn.box.style.display === "none" ? null : drawn.label.textContent);
const hintAt = () => (drawn.hint.style.top === "10px" ? "top" : "bottom");
const picked = () => {
  vi.advanceTimersByTime(200);
  const text = script.take();
  return text && (JSON.parse(text) as BrowserPick & { cancel?: true });
};

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `
    <nav><a>Pricing</a></nav>
    <table><tbody><tr class="order"><td class="id">#1047</td><td class="total">$96.50</td></tr></tbody></table>
    <footer>Terms</footer>`;
  lay(document.body, { left: 0, top: 0, ...VIEW });
  lay(find("nav"), { left: 0, top: 0, width: 800, height: 60 });
  lay(find("nav a"), { left: 330, top: 20, width: 47, height: 23 });
  for (const outer of ["table", "tbody"]) lay(find(outer), { left: 24, top: 160, width: 692, height: 200 });
  lay(find("tr"), { left: 24, top: 200, width: 692, height: 44 });
  lay(find(".id"), { left: 24, top: 200, width: 120, height: 44 });
  lay(find(".total"), { left: 540, top: 200, width: 100, height: 44 });
  lay(find("footer"), { left: 0, top: 540, width: 800, height: 60 });

  Object.assign(window, { innerWidth: VIEW.width, innerHeight: VIEW.height });
  document.elementFromPoint = () => under;
  const attach = Element.prototype.attachShadow;
  const shadows: ShadowRoot[] = [];
  Element.prototype.attachShadow = function (init) {
    const shadow = attach.call(this, init);
    shadows.push(shadow);
    return shadow;
  };
  const key = `__lpmPick_${tests++}`;
  new Function(source.replace("__LPM_PICK_KEY__", `"${key}"`).replace("__LPM_PICK_AGENT__", '"Codex"'))();
  Element.prototype.attachShadow = attach;
  script = (window as unknown as Record<string, Script>)[key];
  const [box, , label, hint] = shadows[0].children as unknown as HTMLElement[];
  drawn = { box, label, hint };
  hint.getBoundingClientRect = () =>
    rect({ ...HINT, top: hintAt() === "top" ? 10 : VIEW.height - 10 - HINT.height });
});

afterEach(() => {
  script.stop();
  vi.useRealTimers();
});

describe("the pick script's frame", () => {
  it("moves out to the box around it and back in along the same path", () => {
    point(find(".total"), 580, 220);
    expect(framed()).toBe("td.total  100×44");
    press("ArrowUp");
    expect(framed()).toBe("tr.order  692×44");
    press("ArrowUp");
    expect(framed()).toBe("tbody  692×200");
    press("ArrowDown");
    press("ArrowDown");
    expect(framed()).toBe("td.total  100×44");
    press("ArrowDown");
    expect(framed()).toBe("td.total  100×44");
  });

  it("answers the app, for when the page doesn't have the keyboard", () => {
    point(find(".id"), 60, 220);
    script.widen();
    expect(framed()).toBe("tr.order  692×44");
    script.narrow();
    expect(framed()).toBe("td.id  120×44");
  });

  it("stops at the page's body, and does nothing before there's a frame", () => {
    script.widen();
    expect(framed()).toBeNull();
    point(find("footer"), 20, 560);
    for (let i = 0; i < 5; i++) press("ArrowUp");
    expect(framed()).toBe("body  800×600");
  });

  it("stays out while the pointer is on the same thing, and starts over on another", () => {
    point(find(".total"), 580, 220);
    press("ArrowUp");
    point(find(".total"), 581, 221);
    expect(framed()).toBe("tr.order  692×44");
    point(find(".id"), 60, 220);
    expect(framed()).toBe("td.id  120×44");
    press("ArrowDown");
    expect(framed()).toBe("td.id  120×44");
  });

  it("skips what the page has since taken out on the way back in", () => {
    point(find(".total"), 580, 220);
    press("ArrowUp");
    press("ArrowUp");
    find("tr").remove();
    press("ArrowDown");
    expect(framed()).toBe("tbody  692×200");
  });

  it("goes from a component's shadow tree to the element that holds it", () => {
    const card = document.createElement("plan-card");
    const inner = card.attachShadow({ mode: "open" }).appendChild(document.createElement("b"));
    document.body.append(card);
    lay(card, { left: 10, top: 400, width: 300, height: 80 });
    lay(inner, { left: 20, top: 410, width: 90, height: 20 });
    point(inner, 30, 420);
    press("ArrowUp");
    expect(framed()).toBe("plan-card  300×80");
  });

  it("keeps the arrows from scrolling the page, and leaves other keys to it", () => {
    point(find(".total"), 580, 220);
    expect(press("ArrowUp").defaultPrevented).toBe(true);
    expect(press("ArrowUp", { metaKey: true }).defaultPrevented).toBe(false);
    expect(press("ArrowLeft").defaultPrevented).toBe(false);
    expect(framed()).toBe("tr.order  692×44");
  });

  it("sends the box that's framed", () => {
    point(find(".total"), 580, 220);
    press("ArrowUp");
    point(find(".total"), 580, 220, "click");
    expect(picked()).toMatchObject({ kind: "element", tag: "tr", rect: { x: 24, y: 200, width: 692, height: 44 } });
  });

  it("sends what was clicked when that isn't what was framed", () => {
    point(find(".total"), 580, 220);
    press("ArrowUp");
    point(find("footer"), 20, 560, "click");
    expect(picked()).toMatchObject({ tag: "footer" });
  });

  it("ends on Esc", () => {
    press("Escape");
    expect(picked()).toEqual({ cancel: true });
  });
});

describe("the pick script's hint", () => {
  it("says who the pick goes to, and follows a change", () => {
    expect(drawn.hint.textContent).toBe(
      "Click to send an element to Codex · ↑ picks the box around it · Shift-drag for an area · Esc to cancel",
    );
    script.name("Claude");
    expect(drawn.hint.textContent).toContain("to Claude ·");
    script.name(null);
    expect(drawn.hint.textContent).toContain("to the agent ·");
  });

  it("starts at the bottom and moves out of the pointer's way, both ways", () => {
    expect(hintAt()).toBe("bottom");
    point(find("nav a"), 350, 30);
    expect(hintAt()).toBe("bottom");
    point(null, 400, 540);
    expect(hintAt()).toBe("top");
    point(null, 400, 300);
    expect(hintAt()).toBe("top");
    point(find("nav a"), 350, 30);
    expect(hintAt()).toBe("bottom");
  });

  it("doesn't cover what's pointed at from its far end", () => {
    point(find("footer"), 20, 560);
    expect(hintAt()).toBe("top");
  });

  it("stays put over a frame that reaches both ends", () => {
    point(document.body, 20, 300);
    expect(hintAt()).toBe("bottom");
    point(document.body, 400, 580);
    expect(hintAt()).toBe("top");
    point(document.body, 20, 300);
    expect(hintAt()).toBe("top");
  });

  it("makes room for an area being dragged", () => {
    send("pointerdown", { clientX: 20, clientY: 400, button: 0, shiftKey: true });
    point(null, 190, 500);
    expect(hintAt()).toBe("bottom");
    point(null, 700, 595);
    expect(hintAt()).toBe("top");
  });
});
