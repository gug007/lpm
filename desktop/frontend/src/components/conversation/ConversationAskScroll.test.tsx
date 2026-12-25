// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const left = vi.hoisted(() => ({ value: null as { below: number; total: number } | null }));
vi.mock("./useLinesLeft", () => ({ LINES_BAR_PX: 24, useLinesLeft: () => left.value }));

import { ConversationAskScroll } from "./ConversationAskScroll";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = () =>
  act(() =>
    root.render(
      <ConversationAskScroll text="npm run build">
        <pre>npm run build</pre>
      </ConversationAskScroll>,
    ),
  );

it("says how many lines are left below, and goes to the end", () => {
  left.value = { below: 26, total: 36 };
  show();
  const bar = host.querySelector("button")!;
  expect(bar.textContent).toBe("26 more lines below36 in all");
  const box = host.querySelector<HTMLElement>(".overflow-y-auto")!;
  const scrollTo = vi.fn();
  box.scrollTo = scrollTo;
  Object.defineProperty(box, "scrollHeight", { value: 900 });
  act(() => bar.click());
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 900 }));

  left.value = { below: 1, total: 36 };
  show();
  expect(host.querySelector("button")!.textContent).toContain("1 more line below");
});

it("says nothing with the end in view", () => {
  left.value = null;
  show();
  expect(host.querySelector("button")).toBeNull();
  expect(host.textContent).toBe("npm run build");
});
