// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLateAsk } from "./useLateAsk";

let container: HTMLDivElement;
let root: Root;
const seen: boolean[] = [];

function Probe({ needsYou, working }: { needsYou: boolean; working: boolean }) {
  const { late } = useLateAsk(needsYou, working);
  // Every render that commits, so a render the question left in shows.
  useLayoutEffect(() => {
    seen.push(needsYou || late);
  });
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement("div");
  root = createRoot(container);
  seen.length = 0;
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

const show = (needsYou: boolean, working: boolean) => act(() => root.render(<Probe needsYou={needsYou} working={working} />));

describe("useLateAsk", () => {
  it("keeps the question in every render after the status moves on to working, for a while", () => {
    show(true, false);
    show(false, true);
    expect(seen.every(Boolean)).toBe(true);
    act(() => vi.advanceTimersByTime(10_000));
    expect(seen.at(-1)).toBe(false);
  });

  it("lets it go when the turn ends, and never holds one that wasn't asked", () => {
    show(true, false);
    show(false, true);
    show(false, false);
    expect(seen.at(-1)).toBe(false);
    seen.length = 0;
    show(false, true);
    expect(seen).toEqual([false]);
  });
});
