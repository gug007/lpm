// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: bridge.open,
  EventsOn: () => () => {},
  EventsEmit: vi.fn(),
}));

import { FOOTER_LESSONS } from "../footerLessons";
import { lessonUrl } from "../lessons";
import { AppTipLesson } from "./AppTipLesson";

const lesson = FOOTER_LESSONS[0];
let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  bridge.open.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AppTipLesson lesson={lesson} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("AppTipLesson", () => {
  it("shows the thumbnail, the footer line and the length", () => {
    const button = host.querySelector("button")!;
    expect(button.querySelector("img")?.getAttribute("src")).toContain(lesson.id);
    expect(button.textContent).toContain(lesson.short);
    expect(button.textContent).toMatch(/· \d+:\d\d$/);
  });

  it("opens the lesson on YouTube without taking focus", () => {
    const button = host.querySelector("button")!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    act(() => button.click());
    expect(bridge.open).toHaveBeenCalledWith(lessonUrl(lesson.id));
  });

  it("shows the title and what the lesson teaches on a card while the pointer rests on it", async () => {
    vi.useFakeTimers();
    try {
      const trigger = host.querySelector("button")!.parentElement!;
      act(() => {
        trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        trigger.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
      });
      expect(document.body.textContent).not.toContain(lesson.title);
      await act(async () => vi.advanceTimersByTime(300));
      expect(document.body.textContent).toContain(lesson.title);
      expect(document.body.textContent).toContain(lesson.learn);
      expect(document.body.textContent).toContain("Opens on YouTube");
    } finally {
      vi.useRealTimers();
    }
  });
});
