import { describe, expect, it, vi } from "vitest";

vi.mock("../../peer/projectPorts", () => ({ ownPageUrl: (_p: string, url: string) => url }));

import { addressSuggestions, isTypedAddress } from "./addressSuggestions";

const page = (url: string, title = "", visits = 1, last = 0) => ({ url, title, visits, last });
const PAGES = [
  page("http://localhost:3000/cart/shipping", "Shipping address", 2),
  page("http://localhost:3000/cart", "Your cart", 9),
  page("https://github.com/acme/saas-app/pull/38", "Round cart totals once"),
  page("http://localhost:3000/", "Shop"),
];
const SERVICES = [
  { name: "web", port: 3000 },
  { name: "api", port: 3001 },
];
const offered = (typed: string, pages = PAGES) => addressSuggestions(typed, SERVICES, pages).map((s) => `${s.kind} ${s.text}`);

describe("what the address field offers", () => {
  it("finds pages by address or title, the most used first, then a search", () => {
    expect(offered("cart")).toEqual([
      "page localhost:3000/cart",
      "page localhost:3000/cart/shipping",
      "page github.com/acme/saas-app/pull/38",
      "search Search Google for “cart”",
    ]);
  });

  it("finds services by name and port, in place of their own start page", () => {
    expect(offered("api")).toEqual(["service api", "search Search Google for “api”"]);
    expect(offered("3000")[0]).toBe("service web");
    expect(offered("localhost:3000")).not.toContain("page localhost:3000");
  });

  it("wants every word, wherever it is", () => {
    expect(offered("cart github")).toEqual([
      "page github.com/acme/saas-app/pull/38",
      "search Search Google for “cart github”",
    ]);
  });

  it("stops at six pages", () => {
    const many = Array.from({ length: 9 }, (_, i) => page(`https://docs.example.com/${i}`));
    expect(offered("docs", many)).toHaveLength(7);
  });

  it("goes by the address without its scheme, and offers nothing for no text", () => {
    expect(offered("http://localhost:3000/cart/s")[0]).toBe("page localhost:3000/cart/shipping");
    expect(offered("  ")).toEqual([]);
  });

  it("marks what matched, and opens the page's whole address", () => {
    const [first] = addressSuggestions("cart", SERVICES, PAGES);
    expect(first).toMatchObject({ target: "http://localhost:3000/cart", textMarks: [[15, 19]], noteMarks: [[5, 9]] });
  });

  it("tells an address from words to search for", () => {
    expect(["localhost:3000/ca", ":3000", "example.com"].map(isTypedAddress)).toEqual([true, true, true]);
    expect(["cart", "3000", "how to center"].map(isTypedAddress)).toEqual([false, false, false]);
  });
});
