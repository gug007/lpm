// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../platform")>()),
  isMac: true,
}));

import { RemoveAppDialog } from "./RemoveAppDialog";

let container: HTMLDivElement;
let root: Root;
const onConfirm = vi.fn();

const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const field = () => document.querySelector<HTMLInputElement>('input:not([type="checkbox"])');
const tick = () => act(() => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
const type = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field()!, value);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = () =>
  act(() => {
    field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<RemoveAppDialog onCancel={() => {}} onConfirm={onConfirm} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("RemoveAppDialog", () => {
  it("removes the app alone without a typed word", () => {
    expect(field()).toBeNull();
    act(() => button("Remove")!.click());
    expect(onConfirm).toHaveBeenCalledWith(false);
  });

  it("deletes the data only once lpm is typed", () => {
    tick();
    expect(button("Remove and delete")!.disabled).toBe(true);
    enter();
    type("lp");
    enter();
    expect(button("Remove and delete")!.disabled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();

    type(" LPM ");
    expect(button("Remove and delete")!.disabled).toBe(false);
    act(() => button("Remove and delete")!.click());
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("asks again after the box is cleared and ticked", () => {
    tick();
    type("lpm");
    tick();
    tick();
    expect(field()!.value).toBe("");
    expect(button("Remove and delete")!.disabled).toBe(true);
  });
});
