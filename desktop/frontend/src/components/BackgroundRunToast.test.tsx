// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  copy: vi.fn(async (_text: string) => true),
  listeners: {} as Record<string, (data: unknown) => void>,
}));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: h.copy }));
vi.mock("../notifications/toast", () => ({ toast: {} }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (data: unknown) => void) => {
    h.listeners[name] = cb;
    return () => {};
  },
  EventsOnReady: vi.fn(),
}));

import { trackBackgroundRun } from "../store/backgroundRuns";
import { BackgroundRunToast } from "./BackgroundRunToast";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const RED = "\u001b[31m";
const OFF = "\u001b[0m";

it("draws the output's colors, and copies and quotes it as plain text", async () => {
  trackBackgroundRun("r1");
  h.listeners["action-bg-output"]({ runId: "r1", line: `\u001b[2K${RED}2 failed${OFF}, 3 passed\r` });
  act(() =>
    root.render(
      <BackgroundRunToast
        runId="r1"
        label="Tests"
        status="error"
        startedAt={0}
        endedAt={1000}
        error={`exit status 1: ${RED}2 failed${OFF}`}
        onCancel={vi.fn()}
        onExpand={vi.fn()}
        onResize={vi.fn()}
        onDismiss={vi.fn()}
      />,
    ),
  );
  expect(container.textContent).toContain("exit status 1: 2 failed");

  const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);
  act(() => button("Output")!.click());
  const failed = [...container.querySelectorAll("span")].find((s) => s.textContent === "2 failed")!;
  expect(failed.style.color).not.toBe("");
  expect(container.textContent).not.toMatch(/\[31m|\[0m|\[2K/);

  await act(async () => container.querySelector<HTMLElement>('[aria-label="Copy output"]')!.click());
  expect(h.copy).toHaveBeenCalledWith("2 failed, 3 passed");
});
