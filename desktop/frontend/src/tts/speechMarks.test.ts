// @vitest-environment happy-dom
import { beforeAll, expect, it, vi } from "vitest";

class FakeHighlight extends Set<AbstractRange> {
  priority = 0;
}
const registry = new Map<string, FakeHighlight>();

let markSpeech: typeof import("./speechMarks").markSpeech;
let clearSpeech: typeof import("./speechMarks").clearSpeech;

beforeAll(async () => {
  vi.stubGlobal("Highlight", FakeHighlight);
  vi.stubGlobal("CSS", { highlights: registry });
  ({ markSpeech, clearSpeech } = await import("./speechMarks"));
});

const range = () => document.createRange();

// WebKit repaints what a highlight gains or loses, not what a replaced one
// covered: swapping in new highlights would leave each sentence read painted.
it("moves the marks in place rather than swapping in new highlights", () => {
  const me = Symbol();
  const [first, second, word] = [range(), range(), range()];
  markSpeech(me, first, word);
  const sentence = registry.get("speech-sentence")!;
  const marked = registry.get("speech-word")!;
  expect(marked.priority).toBe(1);

  markSpeech(me, second, word);
  expect(registry.get("speech-sentence")).toBe(sentence);
  expect(registry.get("speech-word")).toBe(marked);
  expect([...sentence]).toEqual([second]);
  expect([...marked]).toEqual([word]);

  const next = range();
  markSpeech(me, null, next);
  expect([...sentence]).toEqual([second]);
  expect([...marked]).toEqual([next]);
});

it("clears only its own reading's marks, keeping them registered", () => {
  const me = Symbol();
  markSpeech(me, range(), range());
  clearSpeech(Symbol());
  expect(registry.get("speech-sentence")!.size).toBe(1);

  clearSpeech(me);
  expect(registry.get("speech-sentence")!.size).toBe(0);
  expect(registry.get("speech-word")!.size).toBe(0);
});
