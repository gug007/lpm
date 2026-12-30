// @vitest-environment happy-dom
import type { Virtualizer } from "@tanstack/react-virtual";
import { expect, it } from "vitest";
import { measureRow } from "./measureRow";

const list = (clientHeight: number) =>
  ({
    scrollElement: { clientHeight },
    options: { getItemKey: (i: number) => `row-${i}`, estimateSize: () => 25 },
    indexFromElement: (row: HTMLElement) => Number(row.dataset.index),
    itemSizeCache: new Map([["row-0", 120]]),
  }) as unknown as Virtualizer<HTMLDivElement, HTMLDivElement>;

const row = (index: number) => {
  const el = document.createElement("div");
  el.dataset.index = String(index);
  return el;
};
const resized = (height: number) => ({ borderBoxSize: [{ blockSize: height, inlineSize: 600 }] }) as unknown as ResizeObserverEntry;

it("takes a row's height as it is on screen", () => {
  expect(measureRow(row(0), resized(80), list(400))).toBe(80);
  expect(measureRow(row(0), resized(0), list(400))).toBe(0);
});

it("keeps the height a row had while the chat is out of sight", () => {
  expect(measureRow(row(0), resized(0), list(0))).toBe(120);
  expect(measureRow(row(1), resized(0), list(0))).toBe(25);
});
