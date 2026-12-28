// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forwardedTo } from "../conversation/agentsTray";
import type { ScheduledPrompt } from "../store/sendLater";

vi.mock("../sendLater/actions", () => ({ cancelScheduled: vi.fn(), editScheduled: vi.fn(), sendScheduledNow: vi.fn() }));

import { ComposerQueueRow } from "./ComposerQueueRow";

let host: HTMLDivElement;
let root: Root;
const row = (text: string) => ({ id: "a", text, images: {}, state: "due", kind: "done" }) as unknown as ScheduledPrompt;
const show = (text: string, cut: boolean) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(cut ? 900 : 300);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
  act(() => root.render(<ComposerQueueRow item={row(text)} onMove={() => {}} />));
};
const arrow = () => host.querySelector<HTMLButtonElement>("button[aria-expanded]");
const words = () => host.querySelector<HTMLElement>("[role=listitem] > span")!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it("unfolds a cut prompt in place, its line breaks as written, and folds it again", () => {
  show("Go through every page\nand list the changes", true);
  expect(words().textContent).toBe("Go through every page and list the changes");
  expect(arrow()?.getAttribute("aria-expanded")).toBe("false");
  act(() => arrow()!.click());
  expect(words().textContent).toBe("Go through every page\nand list the changes");
  expect(arrow()?.getAttribute("aria-expanded")).toBe("true");
  act(() => words().click());
  expect(arrow()?.getAttribute("aria-expanded")).toBe("false");
});

it("has no arrow on a prompt that fits", () => {
  show("Run the link checker", false);
  expect(arrow()).toBeNull();
  act(() => words().click());
  expect(words().className).toContain("truncate");
});

it("shows a message for an agent at work as it was written", () => {
  show(forwardedTo("reviewer", "Check the footer too"), false);
  expect(words().textContent).toBe("Check the footer too");
});

it("shows what it carries as a chip among the words", () => {
  show("Review Uncommitted changes (read when sent, without `a.ts`)\nand stop", false);
  expect(words().textContent?.replace(/\s+/g, " ")).toBe("Review Uncommitted changesread when sentand stop");
  expect(words().querySelector("svg")).not.toBeNull();
});
