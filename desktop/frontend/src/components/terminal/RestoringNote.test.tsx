// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../peer/usePeerState", () => ({
  usePeerState: () => ({ state: { peers: [{ slug: "a1b2c3d4", alias: "Studio" }] }, loaded: true }),
  peerAlias: (peers: { slug: string; alias: string }[], slug: string) => peers.find((p) => p.slug === slug)?.alias,
}));

import { RestoringNote } from "./RestoringNote";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("says how many tabs are coming, and names the computer once it takes a while", () => {
  act(() => root.render(<RestoringNote count={3} peerSlug="a1b2c3d4" />));
  expect(host.textContent).toBe("Bringing back 3 tabs…");
  act(() => vi.advanceTimersByTime(3000));
  expect(host.textContent).toBe("Bringing back 3 tabs…Waiting for Studio");
});

it("names no computer when the terminals are on this one", () => {
  act(() => root.render(<RestoringNote count={1} peerSlug={null} />));
  act(() => vi.advanceTimersByTime(10_000));
  expect(host.textContent).toBe("Bringing back 1 tab…");
});
