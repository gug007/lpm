// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOverlayStore } from "../../store/overlay";
import { Tooltip } from "./Tooltip";

function PopoverButton() {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip content="Memory">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        brain
      </button>
    </Tooltip>
  );
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<PopoverButton />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

const trigger = () => host.querySelector("button")!.parentElement!;
const tooltip = () => document.querySelector('[role="tooltip"]');

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function hover() {
  act(() => {
    trigger().dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
  });
}

function leave() {
  act(() => {
    trigger().dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  });
}

async function click() {
  act(() => host.querySelector("button")!.click());
  await flush();
}

describe("Tooltip over a button that opens a popover", () => {
  it("shows on hover", () => {
    hover();
    expect(tooltip()?.textContent).toBe("Memory");
  });

  it("goes away when the click opens the popover, and stays away on hover", async () => {
    hover();
    await click();
    expect(tooltip()).toBeNull();

    leave();
    hover();
    expect(tooltip()).toBeNull();
  });

  it("comes back only after the pointer leaves the closed trigger and returns", async () => {
    hover();
    await click();
    await click();
    expect(tooltip()).toBeNull();

    leave();
    hover();
    expect(tooltip()?.textContent).toBe("Memory");
  });
});

describe("Tooltip over a list that scrolls", () => {
  afterEach(() => vi.restoreAllMocks());

  let triggerTop: number;
  beforeEach(() => {
    triggerTop = 400;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("tooltip-in") ? new DOMRect(0, 0, 80, 28) : new DOMRect(100, triggerTop, 28, 28);
    });
  });

  const scroll = () =>
    act(() => {
      host.dispatchEvent(new Event("scroll"));
    });

  it("goes when the scroll carries its trigger out from under the pointer", () => {
    hover();
    triggerTop = 340;
    scroll();
    expect(tooltip()).toBeNull();
  });

  it("stays for a scroll that leaves its trigger where it was", () => {
    hover();
    scroll();
    expect(tooltip()?.textContent).toBe("Memory");
  });
});

describe("Tooltip with buttons of its own", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const pressed = vi.fn();
  const extend = () => [...document.querySelectorAll("button")].find((b) => b.textContent === "+1 h");
  const pointer = (type: "mouseover" | "mouseout", el: Element) =>
    act(() => {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
    });

  beforeEach(() => {
    act(() =>
      root.render(
        <Tooltip
          interactive
          content={
            <button type="button" onClick={pressed}>
              +1 h
            </button>
          }
        >
          <button type="button">row</button>
        </Tooltip>,
      ),
    );
  });

  it("stays up while the pointer crosses onto it, and its buttons work", () => {
    hover();
    expect(extend()).toBeDefined();
    expect(tooltip()).toBeNull();

    leave();
    act(() => vi.advanceTimersByTime(100));
    pointer("mouseover", extend()!);
    act(() => vi.advanceTimersByTime(1_000));
    act(() => extend()!.click());

    expect(pressed).toHaveBeenCalled();
    expect(extend()).toBeDefined();
  });

  it("steps aside for a dialog that opens while the pointer is still on it", () => {
    hover();
    act(() => useOverlayStore.getState().push());

    expect(extend()).toBeUndefined();
    act(() => useOverlayStore.getState().pop());
  });

  it("goes a moment after the pointer leaves it", () => {
    hover();
    leave();
    act(() => vi.advanceTimersByTime(250));

    expect(extend()).toBeUndefined();
  });

  it("goes when one of its buttons is pressed, if its buttons each finish the job", () => {
    act(() =>
      root.render(
        <Tooltip
          interactive
          dismissOnClick
          content={
            <button type="button" onClick={pressed}>
              +1 h
            </button>
          }
        >
          <button type="button">row</button>
        </Tooltip>,
      ),
    );
    hover();
    act(() => extend()!.click());

    expect(pressed).toHaveBeenCalled();
    expect(extend()).toBeUndefined();
  });

  it("goes a moment after the pointer leaves the card itself", () => {
    hover();
    pointer("mouseover", extend()!);
    pointer("mouseout", extend()!);
    act(() => vi.advanceTimersByTime(250));

    expect(extend()).toBeUndefined();
  });
});

describe("Tooltip with an arrow", () => {
  afterEach(() => vi.restoreAllMocks());

  // A 320 px card over a 28 px button whose left edge is at triggerLeft.
  function show(triggerLeft: number) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("tooltip-in") ? new DOMRect(0, 0, 320, 300) : new DOMRect(triggerLeft, 700, 28, 28);
    });
    act(() =>
      root.render(
        <Tooltip content="card" wide flush arrow="red">
          <button type="button">video</button>
        </Tooltip>,
      ),
    );
    hover();
    const card = document.querySelector<HTMLElement>(".tooltip-in")!;
    return { card, arrow: card.querySelector<HTMLElement>("[aria-hidden]")! };
  }

  it("points at the middle of its trigger from the card's near edge, in the color it is given", () => {
    const { arrow } = show(486);
    expect(arrow.style.left).toBe("154px");
    expect(arrow.style.bottom).toBe("-6px");
    expect(arrow.style.background).toBe("red");
  });

  it("stays on the card when the window's edge pushes the card aside", () => {
    const { card, arrow } = show(0);
    expect(card.style.left).toBe("8px");
    expect(arrow.style.left).toBe("12px");
  });

  it("leaves the padding to a flush card", () => {
    expect(show(486).card.className).not.toContain("px-3.5");
  });

  it("is not drawn unless asked for", () => {
    hover();
    expect(tooltip()?.querySelector("[aria-hidden]")).toBeNull();
  });
});

describe("Tooltip that may flip", () => {
  afterEach(() => vi.restoreAllMocks());

  // A 300 px card for a 28 px button whose top is at triggerTop, in a 900 px window.
  function show(triggerTop: number, flip: boolean) {
    vi.stubGlobal("innerHeight", 900);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("tooltip-in") ? new DOMRect(0, 0, 320, 300) : new DOMRect(400, triggerTop, 28, 28);
    });
    act(() =>
      root.render(
        <Tooltip content="card" side="bottom" wide flip={flip}>
          <button type="button">read</button>
        </Tooltip>,
      ),
    );
    hover();
    return document.querySelector<HTMLElement>(".tooltip-in")!;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("opens above a trigger too near the window's bottom for it", () => {
    expect(show(800, true).style.top).toBe(`${800 - 300 - 8}px`);
  });

  it("stays on its side where it fits", () => {
    expect(show(200, true).style.top).toBe(`${200 + 28 + 8}px`);
  });

  it("is only pushed back inside the window when it isn't asked to flip", () => {
    expect(show(800, false).style.top).toBe(`${900 - 8 - 300}px`);
  });
});
