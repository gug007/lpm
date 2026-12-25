// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RowNumber } from "./RowNumber";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const changed = vi.fn();
const outer = vi.fn();

function Harness({ min }: { min: number }) {
  const [value, setValue] = useState(6);
  return (
    <div onKeyDown={(e) => outer(e.defaultPrevented)}>
      <RowNumber
        value={value}
        min={min}
        onChange={(n) => {
          changed(n);
          setValue(n);
        }}
      />
    </div>
  );
}

const field = () => host.querySelector("input")!;
const show = (min = 1) => act(() => root.render(<Harness min={min} />));
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const leave = () => act(() => field().dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
const press = (init: KeyboardEventInit) =>
  act(() => field().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })));

beforeEach(() => {
  changed.mockClear();
  outer.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("RowNumber", () => {
  it("can be cleared and typed again", () => {
    show();
    type("");
    expect(field().value).toBe("");
    expect(changed).not.toHaveBeenCalled();
    type("3");
    type("30");
    expect(field().value).toBe("30");
    expect(changed).toHaveBeenLastCalledWith(30);
    leave();
    expect(field().value).toBe("30");
  });

  it("takes a second number above the first in a range", () => {
    show(6);
    type("2");
    expect(changed).not.toHaveBeenCalled();
    expect(field().value).toBe("2");
    type("24");
    expect(changed).toHaveBeenLastCalledWith(24);
  });

  it("settles when it is left: the last good number, or the lowest", () => {
    show(2);
    type("");
    leave();
    expect(field().value).toBe("6");
    expect(changed).not.toHaveBeenCalled();
    type("1");
    leave();
    expect(field().value).toBe("2");
  });

  it("settles on Return, and lets the shortcut save only a settled number", () => {
    show(2);
    type("1");
    press({ key: "Enter" });
    expect(field().value).toBe("2");

    type("");
    press({ key: "Enter", metaKey: true });
    expect(outer).toHaveBeenLastCalledWith(true);
    expect(field().value).toBe("2");
    press({ key: "Enter", metaKey: true });
    expect(outer).toHaveBeenLastCalledWith(false);
  });
});
