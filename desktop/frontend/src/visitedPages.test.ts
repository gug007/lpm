// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./peer/projectPorts", () => ({
  ownPageUrl: (project: string, url: string) =>
    project.startsWith("studio:") ? url.replace(":51234/", ":3000/") : url,
}));

import { forgetVisit, forgetVisits, nameVisit, recordVisit, unrecordVisit, visitedPages } from "./visitedPages";

const urls = (project = "shop") => visitedPages(project).map((p) => p.url);

beforeEach(() => localStorage.clear());

describe("the pages a project's browser tabs opened", () => {
  it("counts each opening, and puts the most used first", () => {
    recordVisit("shop", "http://localhost:3000/cart", 1);
    recordVisit("shop", "http://localhost:3000/orders", 2);
    recordVisit("shop", "http://localhost:3000/cart", 3);
    expect(visitedPages("shop")).toEqual([
      { url: "http://localhost:3000/cart", title: "", visits: 2, last: 3 },
      { url: "http://localhost:3000/orders", title: "", visits: 1, last: 2 },
    ]);
  });

  it("keeps each project's pages to itself, and drops them with the project", () => {
    recordVisit("shop", "http://localhost:3000/");
    recordVisit("blog", "http://localhost:4000/");
    expect(urls("blog")).toEqual(["http://localhost:4000/"]);
    forgetVisits("shop");
    expect(urls("shop")).toEqual([]);
    expect(urls("blog")).toEqual(["http://localhost:4000/"]);
  });

  it("names a page, and lets one go", () => {
    recordVisit("shop", "http://localhost:3000/cart");
    nameVisit("shop", "http://localhost:3000/cart", "  Your cart ");
    nameVisit("shop", "http://localhost:3000/never", "Never opened");
    expect(visitedPages("shop").map((p) => p.title)).toEqual(["Your cart"]);
    forgetVisit("shop", "http://localhost:3000/cart");
    expect(urls()).toEqual([]);
  });

  it("takes back an opening that failed", () => {
    recordVisit("shop", "https://nowhere.example/");
    recordVisit("shop", "https://example.com/");
    recordVisit("shop", "https://example.com/");
    unrecordVisit("shop", "https://nowhere.example/");
    unrecordVisit("shop", "https://example.com/");
    expect(visitedPages("shop").map((p) => [p.url, p.visits])).toEqual([["https://example.com/", 1]]);
  });

  it("leaves out searches, addresses with a password in them and pages of no server", () => {
    for (const url of [
      "https://www.google.com/search?q=cart",
      "https://me:secret@example.com/",
      "data:text/html,hi",
      "about:blank",
    ])
      recordVisit("shop", url);
    expect(urls()).toEqual([]);
  });

  it("knows a connected computer's page by the project's own port", () => {
    recordVisit("studio:shop", "http://localhost:51234/cart");
    expect(urls("studio:shop")).toEqual(["http://localhost:3000/cart"]);
  });

  it("holds on to the page just opened when there are too many", () => {
    for (let i = 0; i < 200; i++) {
      recordVisit("shop", `http://localhost:3000/${i}`, i);
      recordVisit("shop", `http://localhost:3000/${i}`, i);
    }
    recordVisit("shop", "http://localhost:3000/new", 999);
    expect(urls()).toHaveLength(200);
    expect(urls()).toContain("http://localhost:3000/new");
    expect(urls()).not.toContain("http://localhost:3000/0");
  });
});
