// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ copy: vi.fn(async () => true) }));
vi.mock("../../copyToClipboard", () => ({ copyToClipboard: mocks.copy }));
vi.mock("../../localServer", () => ({ serverName: (_: string, url: string) => new URL(url).host }));

import { SiteButton } from "./SiteButton";

let root: Root;
let container: HTMLDivElement;
const clear = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const open = async (url: string) => {
  await act(async () => root.render(<SiteButton projectName="shop" url={url} onClear={clear} />));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="This site"]')!.click());
};
const row = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("[data-context-menu] button")].find((b) => b.textContent!.startsWith(label))!;

it("copies the address and clears the site, closing after either", async () => {
  await open("http://localhost:3000/cart?id=1");
  expect(document.querySelector("[data-context-menu]")!.textContent).toMatch(/^localhost:3000Copy the address/);
  await act(async () => row("Copy the address").click());
  expect(mocks.copy).toHaveBeenCalledWith("http://localhost:3000/cart?id=1");
  expect(document.querySelector("[data-context-menu]")).toBeNull();

  await open("http://localhost:3000/cart?id=1");
  expect(row("Clear this site's data").textContent).toContain("All ports of localhost share it.");
  await act(async () => row("Clear this site's data").click());
  expect(clear).toHaveBeenCalledOnce();
});

it("says so for a page that isn't a website's", async () => {
  await open("lpm-preview://localhost/a.html");
  expect(row("Clear this site's data").disabled).toBe(true);
  expect(row("Clear this site's data").textContent).toContain("can't clear this page's data alone");
});
