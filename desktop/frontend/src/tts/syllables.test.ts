import { expect, it } from "vitest";
import { syllables } from "./syllables";

it.each([
  ["made", 1],
  ["changed", 1],
  ["decoded", 3],
  ["people", 2],
  ["can't", 1],
  ["reply's", 2],
  ["API", 3],
  ["OpenAI", 4],
  ["useReadAloud.ts", 7],
  ["600", 3],
])("says %s in about %i syllables", (word, count) => {
  expect(syllables(word)).toBe(count);
});
