// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const trigger = vi.hoisted(() => vi.fn());
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ triggerRemoteTerminalOp: trigger }) } }));

import { useTabRename } from "../store/tabRename";
import { RenameTabDialog } from "./RenameTabDialog";

let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<RenameTabDialog />));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const type = (value: string) =>
  act(() => {
    const input = document.querySelector("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

it("renames the tab it was asked about, wherever that is", async () => {
  act(() => useTabRename.getState().ask({ project: "web", terminalId: "web-1", name: "Claude 2" }));
  await act(async () => void (await new Promise((r) => requestAnimationFrame(r))));
  const input = document.querySelector("input")!;
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, "Claude 2".length]);
  type("Checkout bug");
  act(() => document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(trigger).toHaveBeenCalledWith("web", "rename", "web-1", "Checkout bug", [], undefined);
  expect(useTabRename.getState().tab).toBeNull();
});
