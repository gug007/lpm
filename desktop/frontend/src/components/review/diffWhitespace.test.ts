import { afterEach, expect, it, vi } from "vitest";
import { onlyWhitespaceChanged } from "./diffWhitespace";

afterEach(() => vi.unstubAllGlobals());

it("tells a file that only moved sideways", () => {
  expect(onlyWhitespaceChanged("a\n  b\n", "a\n    b  \n")).toBe(true);
  expect(onlyWhitespaceChanged("a\r\nb\r\n", "a\nb\n")).toBe(true);
  expect(onlyWhitespaceChanged("a\nb\n", "a\nb\n")).toBe(false);
  expect(onlyWhitespaceChanged("a\nb\n", "a\n\nb\n")).toBe(false);
  expect(onlyWhitespaceChanged("a b", "a  b")).toBe(false);
});

it("is off until turned on, then kept for the next start", async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  const start = async () => {
    vi.resetModules();
    return (await import("./diffWhitespace")).useDiffWhitespace;
  };
  const first = await start();
  expect(first.getState().hidden).toBe(false);
  first.getState().setHidden(true);
  expect((await start()).getState().hidden).toBe(true);
});
