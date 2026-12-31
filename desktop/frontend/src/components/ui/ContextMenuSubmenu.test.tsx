// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContextMenuItem } from "./ContextMenuItem";
import { ContextMenuShell } from "./ContextMenuShell";
import { ContextMenuSubmenu } from "./ContextMenuSubmenu";

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const openDefault = vi.fn();

const focused = () => document.activeElement?.textContent ?? "";
const row = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
const press = (key: string) =>
  act(async () => {
    const target = document.activeElement ?? document.body;
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    if (key === "Enter" && !event.defaultPrevented && target instanceof HTMLButtonElement) target.click();
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <ContextMenuShell x={10} y={10} onClose={onClose}>
        <ContextMenuItem label="Copy path" onClick={() => {}} />
        <ContextMenuSubmenu label="Git">
          <ContextMenuItem label="Fetch" disabled onClick={() => {}} />
          <ContextMenuItem label="Pull" onClick={() => {}} />
          <ContextMenuSubmenu label="Auto pull">
            <ContextMenuItem label="On" onClick={() => {}} />
          </ContextMenuSubmenu>
          <input aria-label="Branch" />
          <ContextMenuItem label="Push" onClick={() => {}} />
        </ContextMenuSubmenu>
        <ContextMenuSubmenu label="Open with" onActivate={openDefault}>
          <ContextMenuItem label="Zed" onClick={() => {}} />
        </ContextMenuSubmenu>
      </ContextMenuShell>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("a submenu by keyboard", () => {
  it("opens on → with its first row picked, and goes back on ← or Escape", async () => {
    for (const back of ["ArrowLeft", "Escape"]) {
      row("Git").focus();
      await press("ArrowRight");
      expect(focused()).toBe("Pull");
      expect(row("Git").getAttribute("aria-expanded")).toBe("true");
      await press(back);
      expect(focused()).toBe("Git");
      expect(row("Pull")).toBeUndefined();
      expect(onClose).not.toHaveBeenCalled();
    }
    await press("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("opens on Return too, unless Return is the row's own action", async () => {
    row("Git").focus();
    await press("Enter");
    expect(focused()).toBe("Pull");
    await press("ArrowLeft");
    row("Open with").focus();
    await press("Enter");
    expect(openDefault).toHaveBeenCalledTimes(1);
    await press("ArrowRight");
    expect(focused()).toBe("Zed");
  });

  it("keeps ↑ and ↓ inside the open one, and out of it before", async () => {
    row("Git").focus();
    await press("ArrowRight");
    const seen = [focused()];
    for (let i = 0; i < 3; i++) {
      await press("ArrowDown");
      seen.push(focused());
    }
    expect(seen).toEqual(["Pull", "Auto pull", "Push", "Pull"]);
    await press("ArrowUp");
    expect(focused()).toBe("Push");
    row("Git").focus();
    await press("ArrowDown");
    expect(focused()).toBe("Open with");
  });

  it("goes back one level at a time", async () => {
    row("Git").focus();
    await press("ArrowRight");
    await press("ArrowDown");
    await press("ArrowRight");
    expect(focused()).toBe("On");
    await press("ArrowLeft");
    expect(focused()).toBe("Auto pull");
    await press("ArrowLeft");
    expect(focused()).toBe("Git");
  });

  it("leaves a field its own arrow keys", async () => {
    row("Git").focus();
    await press("ArrowRight");
    const field = container.querySelector("input")!;
    field.focus();
    await press("ArrowLeft");
    await press("ArrowDown");
    expect(document.activeElement).toBe(field);
    await press("Escape");
    expect(focused()).toBe("Git");
  });
});
