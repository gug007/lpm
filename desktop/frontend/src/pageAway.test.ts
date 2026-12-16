// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { initPageAway } from "./pageAway";

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  setHidden(false);
  document.documentElement.removeAttribute("data-away");
});

describe("initPageAway", () => {
  it("marks the page while its window is hidden and clears it when shown", () => {
    initPageAway();
    expect(document.documentElement.hasAttribute("data-away")).toBe(false);

    setHidden(true);
    expect(document.documentElement.hasAttribute("data-away")).toBe(true);

    setHidden(false);
    expect(document.documentElement.hasAttribute("data-away")).toBe(false);
  });
});
