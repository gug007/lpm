// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: bridge.open }));
vi.mock("../GlobalPageHeader", () => ({
  GLOBAL_COLUMN: "",
  GLOBAL_SCROLL: "",
  GlobalPageHeader: (props: { title: ReactNode; description: ReactNode; actions: ReactNode }) => (
    <header>
      <h1>{props.title}</h1>
      <p>{props.description}</p>
      {props.actions}
    </header>
  ),
}));

import { CATALOG_LESSONS } from "../../lessonCatalog";
import { lessonUrl } from "../../lessons";
import { LESSON_TOPICS } from "../../lessonTopics";
import { LESSONS_TAGLINE, isNewLesson, matchesInOtherTopics } from "./lessonsModel";
import { LessonsView } from "./LessonsView";

const NOW = new Date(2026, 11, 11, 12);
let host: HTMLDivElement;
let root: Root;

const sections = () => [...host.querySelectorAll("section")].map((s) => s.getAttribute("aria-label"));
const cards = (within: ParentNode = host) =>
  [...within.querySelectorAll<HTMLButtonElement>("section button[title]")];
const button = (text: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;

function search(text: string) {
  const input = host.querySelector<HTMLInputElement>('input[aria-label="Search lessons"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  bridge.open.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<LessonsView />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("LessonsView", () => {
  it("says what the lessons are for, and lists every one under its topic", () => {
    expect(host.querySelector("header")!.textContent).toContain(`${LESSONS_TAGLINE}.`);
    expect(sections()).toEqual(["New this week", ...LESSON_TOPICS.map((t) => t.title)]);
    const byTopic = [...host.querySelectorAll("section")].slice(1).flatMap((s) => cards(s));
    expect(byTopic.map((c) => c.title).sort()).toEqual(CATALOG_LESSONS.map((l) => l.title).sort());
  });

  it("puts the week's new lessons on top, marked New", () => {
    const fresh = cards(host.querySelector('section[aria-label="New this week"]')!);
    const expected = CATALOG_LESSONS.filter((l) => isNewLesson(l.published, NOW));
    expect(fresh.map((c) => c.title)).toEqual(expected.map((l) => l.title));
    for (const card of fresh) expect(card.textContent).toContain("New");
  });

  it("keeps to the topic picked", () => {
    act(() => button("Automations").click());
    expect(sections()).toEqual(["Automations"]);
    expect(button("Automations").getAttribute("aria-pressed")).toBe("true");
    act(() => button("All").click());
    expect(sections()[0]).toBe("New this week");
  });

  it("searches names, titles and what each teaches, and offers the way back from no match", () => {
    search("codex statusline");
    expect(sections()).not.toContain("New this week");
    const found = cards();
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThan(CATALOG_LESSONS.length);

    search("zzzz");
    expect(cards()).toEqual([]);
    expect(host.textContent).toContain("No lesson matches “zzzz”.");
    act(() => button("Show all lessons").click());
    expect(cards().length).toBeGreaterThanOrEqual(CATALOG_LESSONS.length);
  });

  it("says when other topics have what the picked one doesn't, and keeps the search on the way there", () => {
    act(() => button("Get started").click());
    search("limit");
    const others = matchesInOtherTopics(CATALOG_LESSONS, "get-started", "limit");
    expect(others).toBeGreaterThan(0);
    expect(cards()).toEqual([]);
    expect(host.textContent).toContain("No lesson in Get started matches “limit”.");
    act(() => button(`Show ${others} in other topics`).click());
    expect(host.querySelector("input")!.value).toBe("limit");
    expect(button("All").getAttribute("aria-pressed")).toBe("true");
    expect(cards()).toHaveLength(others);

    act(() => button("Get started").click());
    search("zzzz");
    expect(host.textContent).toContain("No lesson matches “zzzz”. Show all lessons");
  });

  it("opens a lesson on YouTube", () => {
    const card = cards()[0];
    const lesson = CATALOG_LESSONS.find((l) => l.title === card.title)!;
    act(() => card.click());
    expect(bridge.open).toHaveBeenCalledWith(lessonUrl(lesson.id));
  });
});
