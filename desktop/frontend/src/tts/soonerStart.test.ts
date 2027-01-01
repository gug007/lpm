import { expect, it } from "vitest";
import { soonerStart } from "./soonerStart";

const OPENING = "Kokoro reads this reply on your own computer, so nothing leaves it.";
const REST = "The rest is read after that. ".repeat(12).trim();

it("breaks a long first paragraph after its opening sentence, then once more", () => {
  const lines = soonerStart(`${OPENING} ${REST}`).split("\n");
  expect(lines[0]).toBe(OPENING);
  expect(lines).toHaveLength(3);
  expect(lines[1].length).toBeGreaterThanOrEqual(180);
  expect(lines[1].endsWith(".")).toBe(true);
});

it("leaves every word where it was", () => {
  const text = `${OPENING} ${REST}\nAnother paragraph.`;
  const out = soonerStart(text);
  expect(out).toHaveLength(text.length);
  expect(out.replace(/\n/g, " ")).toBe(text.replace(/\n/g, " "));
});

it("takes a short opening together with what follows, so the voice doesn't run out", () => {
  expect(soonerStart(`Done. ${OPENING} ${REST}`).split("\n")[0]).toBe(`Done. ${OPENING}`);
});

it("leaves a paragraph that's already short, and the ones after it", () => {
  const text = `Done.\n${OPENING} ${REST}`;
  expect(soonerStart(text)).toBe(text);
});

it("doesn't take an abbreviation for the end of a sentence", () => {
  const first = "It checks every project that lpm already knows about first, e.g. React ones.";
  expect(soonerStart(`${first} ${REST}`).split("\n")[0]).toBe(first);
});

it.each([
  "I compared how the two build tools handle this kind of project, Vite vs. Webpack, and the first is faster.",
  "The bug was first described in a long thread and then again in issue No. 42 of the tracker.",
])("breaks only after the whole of: %s", (first) => {
  expect(soonerStart(`${first} ${REST}`).split("\n")[0]).toBe(first);
});

it("leaves text without sentences alone", () => {
  const text = "word ".repeat(200).trim();
  expect(soonerStart(text)).toBe(text);
});
