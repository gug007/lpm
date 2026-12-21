// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { findAnchor, headingSlug, scrollToAnchor } from "./markdownAnchor";

function page(html: string): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
}

describe("headingSlug", () => {
  it("matches the ids GitHub gives", () => {
    expect(headingSlug("Setup")).toBe("setup");
    expect(headingSlug("Prices & taxes")).toBe("prices--taxes");
    expect(headingSlug("What's new in 2.0?")).toBe("whats-new-in-20");
    expect(headingSlug("Établir_le plan")).toBe("établir_le-plan");
  });
});

describe("findAnchor", () => {
  const doc = page(
    '<h2>Setup</h2><h2>Shipping <code>rates</code></h2><h3>Setup</h3><p id="user-content-fn-1">note</p>',
  );
  const [setup, shipping, again] = doc.querySelectorAll("h2, h3");

  it("finds a heading by the link a contents list uses", () => {
    expect(findAnchor(doc, "setup")).toBe(setup);
    expect(findAnchor(doc, "shipping-rates")).toBe(shipping);
    expect(findAnchor(doc, "Setup")).toBe(setup);
  });

  it("numbers headings of the same name", () => {
    expect(findAnchor(doc, "setup-1")).toBe(again);
  });

  it("finds an element with its own id, and nothing for the rest", () => {
    expect(findAnchor(doc, "fn-1")?.textContent).toBe("note");
    expect(findAnchor(doc, "user-content-fn-1")?.textContent).toBe("note");
    expect(findAnchor(doc, "missing")).toBeNull();
  });
});

describe("scrollToAnchor", () => {
  it("goes to the named heading, or back to the start", () => {
    const doc = page("<h2>Établir le plan</h2>");
    const heading = doc.querySelector("h2")!;
    heading.scrollIntoView = vi.fn();
    doc.scrollTo = vi.fn();
    scrollToAnchor(doc, "#%C3%A9tablir-le-plan");
    expect(heading.scrollIntoView).toHaveBeenCalledTimes(1);
    scrollToAnchor(doc, "#%");
    expect(doc.scrollTo).not.toHaveBeenCalled();
    scrollToAnchor(doc, "#top");
    scrollToAnchor(doc, "#");
    expect(doc.scrollTo).toHaveBeenCalledTimes(2);
  });
});
