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

import { catalogLesson } from "../lessonCatalog";
import { lessonUrl } from "../lessons";
import { APP_TIPS } from "./appTips";
import { AppTipItem } from "./AppTipItem";
import { footerCardButton, openFooterCard } from "./lessons/footerCardTesting";
import { LESSONS_TAGLINE } from "./lessons/lessonsModel";

const on = { next: vi.fn(), hide: vi.fn() };
let host: HTMLDivElement;
let root: Root;

const tip = (id: string) => APP_TIPS.find((t) => t.id === id)!;

async function render(id: string) {
  await act(async () => root.render(<AppTipItem item={{ kind: "tip", tip: tip(id) }} onNext={on.next} onHide={on.hide} />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  bridge.open.mockClear();
  nav.openMainView.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("AppTipText", () => {
  it("shows the tip's words", async () => {
    await render("mention");
    expect(host.textContent).toContain("to mention files, branches, changes, or terminals");
  });

  it("offers the lesson on the same thing on its card", async () => {
    await render("review-diff");
    const lesson = catalogLesson(tip("review-diff").lesson!)!;
    await openFooterCard(host.firstElementChild!);
    expect(document.body.textContent).toContain("Watch how");
    act(() => footerCardButton(lesson.name)!.click());
    expect(bridge.open).toHaveBeenCalledWith(lessonUrl(lesson.id));
  });

  it("leads to every lesson, also from a tip with no lesson of its own", async () => {
    await render("new-terminal");
    await openFooterCard(host.firstElementChild!);
    expect(document.body.textContent).not.toContain("Watch how");
    act(() => footerCardButton(LESSONS_TAGLINE)!.click());
    expect(nav.openMainView).toHaveBeenCalledWith("lessons");
  });
});
