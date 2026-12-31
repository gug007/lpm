// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

let container: HTMLDivElement;
let root: Root;
const onConfirm = vi.fn();
const onCancel = vi.fn();

const show = (props: Partial<ComponentProps<typeof ConfirmDialog>> = {}) =>
  act(async () =>
    root.render(
      <ConfirmDialog open title="Archive shop?" body="" confirmLabel="Archive" onCancel={onCancel} onConfirm={onConfirm} {...props} />,
    ),
  );
const focused = () => document.activeElement?.textContent;

// What a browser does with Return on a button: keydown, keypress, then a click.
const enter = ({ repeat = false, down = true } = {}) =>
  act(async () => {
    const target = document.activeElement as HTMLElement;
    const send = (type: string) => {
      const event = new KeyboardEvent(type, { key: "Enter", repeat, bubbles: true, cancelable: true });
      // React reads a keypress by its character code.
      if (type === "keypress") Object.defineProperty(event, "charCode", { value: 13 });
      return target.dispatchEvent(event);
    };
    if (down && !send("keydown")) return;
    if (send("keypress") && target instanceof HTMLButtonElement) target.click();
  });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("Return in a question", () => {
  it("presses the main button when nothing is lost by it", async () => {
    await show();
    expect(focused()).toBe("Archive");
    await enter();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("presses Cancel beside a red button, and nothing where a name is typed", async () => {
    await show({ variant: "destructive" });
    expect(focused()).toBe("Cancel");
    act(() => root.unmount());
    root = createRoot(container);
    await show({ secondaryLabel: "Discard", secondaryVariant: "destructive", onSecondary: vi.fn() });
    expect(focused()).toBe("Cancel");
    act(() => root.unmount());
    root = createRoot(container);
    await show({ confirmText: "shop" });
    expect(document.activeElement?.tagName).toBe("INPUT");
    await enter();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("isn't answered by one held down from what opened it", async () => {
    await show();
    await enter({ down: false });
    await enter({ repeat: true });
    expect(onConfirm).not.toHaveBeenCalled();
    await enter();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("moves to the main button once that can be pressed", async () => {
    await show({ disabled: true });
    expect(focused()).toBe("Cancel");
    await show();
    expect(focused()).toBe("Archive");
  });

  it("cancels on Escape", async () => {
    await show();
    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
