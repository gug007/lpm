// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {}, EventsEmit: () => {} }));

import type { PullAbout } from "../../pulls";
import { PullAboutBlock } from "./PullAboutBlock";

const about = (body: string): PullAbout => ({
  author: "maria",
  createdAt: Math.floor(Date.now() / 1000) - 3 * 3600,
  head: "perf/invoice-search",
  base: "main",
  body,
});

let host: HTMLDivElement;
let root: Root;
const show = (body: string) => act(() => root.render(<PullAboutBlock about={about(body)} />));
const more = () => host.querySelector("button");
const tall = (px: number) => vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(px);

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it("says who opened it, when, and the branches it joins", () => {
  show("");
  expect(host.textContent).toBe("maria opened this 3h ago · perf/invoice-search → main");
});

it("draws the description without a template's HTML, and pictures as links", () => {
  show("<!-- Say why -->\nIt was **slow**.\n\n<details>\n\n![Before](https://github.com/a.png)");
  expect(host.querySelector("strong")?.textContent).toBe("slow");
  expect(host.textContent).not.toMatch(/Say why|details/);
  expect(host.querySelector("img")).toBeNull();
  expect(host.querySelector("a")?.getAttribute("href")).toBe("https://github.com/a.png");
});

it("keeps a folded section's words and a picture written as HTML, and runs nothing", () => {
  show(
    '<details>\n<summary>Release notes</summary>\n\nFixes **two** bugs\n</details>\n\n<img width="400" alt="After" src="https://github.com/b.png">\n<script>alert(1)</script>',
  );
  expect(host.querySelector("summary")?.textContent).toBe("Release notes");
  expect(host.querySelector("details strong")?.textContent).toBe("two");
  expect(host.querySelector("a")?.getAttribute("href")).toBe("https://github.com/b.png");
  expect(host.querySelector("a")?.textContent).toBe("After");
  expect(host.querySelector("img, script")).toBeNull();
  expect(host.textContent).not.toContain("alert");
});

it("cuts a long one until asked for whole", () => {
  tall(400);
  show("Long");
  const box = host.querySelector<HTMLElement>(".overflow-hidden");
  expect(box?.style.maxHeight).toBe("128px");
  expect(more()?.textContent).toBe("Show more");
  act(() => more()!.click());
  expect(host.querySelector(".overflow-hidden")).toBeNull();
  expect(more()?.textContent).toBe("Show less");
  act(() => more()!.click());
  expect(host.querySelector(".overflow-hidden")).not.toBeNull();
});

it("leaves one that is a line over whole", () => {
  tall(150);
  show("Short");
  expect(more()).toBeNull();
});
