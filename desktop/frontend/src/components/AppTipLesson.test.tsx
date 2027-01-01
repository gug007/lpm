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

const nav = vi.hoisted(() => ({ openMainView: vi.fn() }));
vi.mock("../openMainView", () => ({ openMainView: nav.openMainView }));

import { FOOTER_LESSONS } from "../footerLessons";
import { lessonUrl } from "../lessons";
import { AppTipItem } from "./AppTipItem";
import { footerCardButton, openFooterCard } from "./lessons/footerCardTesting";
import { LESSONS_TAGLINE } from "./lessons/lessonsModel";

const lesson = FOOTER_LESSONS[0];
const on = { next: vi.fn(), hide: vi.fn() };
let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  bridge.open.mockClear();
  nav.openMainView.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AppTipItem item={{ kind: "lesson", lesson }} onNext={on.next} onHide={on.hide} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const footerButton = () => host.querySelector("button")!;

describe("AppTipLesson", () => {
  it("shows the thumbnail, the footer line and the length", () => {
    expect(footerButton().querySelector("img")?.getAttribute("src")).toContain(lesson.id);
    expect(footerButton().textContent).toContain(lesson.short);
    expect(footerButton().textContent).toMatch(/· \d+:\d\d$/);
  });

  it("opens the lesson on YouTube without taking focus", () => {
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    footerButton().dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    act(() => footerButton().click());
    expect(bridge.open).toHaveBeenCalledWith(lessonUrl(lesson.id));
  });

  it("shows the title on a card while the pointer rests on it, with no description", async () => {
    expect(document.body.textContent).not.toContain(lesson.title);
    await openFooterCard(footerButton().parentElement!);
    expect(document.body.textContent).toContain(lesson.title);
    expect(document.body.textContent).toContain("Opens on YouTube");
    expect(document.body.textContent).not.toContain(lesson.learn);
  });

  it("opens the lesson from its card, and every lesson from the card's last row", async () => {
    await openFooterCard(footerButton().parentElement!);
    const watch = footerCardButton(lesson.title)!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    watch.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    act(() => watch.click());
    expect(bridge.open).toHaveBeenCalledWith(lessonUrl(lesson.id));
    expect(document.body.textContent).not.toContain(lesson.title);

    await openFooterCard(footerButton().parentElement!);
    act(() => footerCardButton(LESSONS_TAGLINE)!.click());
    expect(nav.openMainView).toHaveBeenCalledWith("lessons");
    expect(document.body.textContent).not.toContain(LESSONS_TAGLINE);
  });
});
