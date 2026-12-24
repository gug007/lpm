// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useMenuMaxHeight } from "./useMenuMaxHeight";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const [top, bottom] = (this.dataset.span ?? "0,0").split(",").map(Number);
    return { top, bottom } as DOMRect;
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function Menu({ placement, span }: { placement: "up" | "down"; span: string }) {
  const { ref, maxHeight } = useMenuMaxHeight<HTMLDivElement>(placement);
  return <div ref={ref} data-span={span} data-height={maxHeight} />;
}

const height = () => Number(container.querySelector<HTMLElement>("[data-height]")!.dataset.height);

const inDialog = (menu: React.ReactNode) => (
  <div data-span="140,520" style={{ overflowY: "auto" }}>
    {menu}
  </div>
);

it("stops at the scrolling box around the menu, not at the window", () => {
  act(() => root.render(inDialog(<Menu key="up" placement="up" span="0,386" />)));
  expect(height()).toBe(386 - 140 - 12);
  act(() => root.render(inDialog(<Menu key="down" placement="down" span="300,900" />)));
  expect(height()).toBe(520 - 300 - 12);
});

it("goes by the window when nothing around it clips", () => {
  act(() => root.render(<Menu placement="up" span="0,386" />));
  expect(height()).toBe(386 - 12);
});
