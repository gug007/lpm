// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../hooks/useToolkitCapabilities", () => ({
  useToolkitCapabilities: () => ({ data: null, error: "", loading: false, scannedAt: 0, refresh: vi.fn() }),
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: vi.fn() }));

const { ToolkitView } = await import("./ToolkitView");

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<ToolkitView project="shop" cwd="/shop" visible focused />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("keeps the filter when Escape only closes an input method's word list", () => {
  const filter = host.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(filter, "リリ");
    filter.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const escape = (keyCode: number) =>
    act(() => void filter.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode, bubbles: true })));
  escape(229);
  expect(filter.value).toBe("リリ");
  escape(27);
  expect(filter.value).toBe("");
});
