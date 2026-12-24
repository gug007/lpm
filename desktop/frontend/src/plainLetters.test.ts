import { expect, it } from "vitest";
import { nameSuggestion } from "./components/commands/skillNames";
import { memorySlug, normalizeSessionName } from "./memorySlug";
import { skillName } from "./toolkitSkill";

const CASES = [
  ["Über Café", "uber-cafe"],
  ["Cafe\u0301", "cafe"],
  ["Smørrebrød Straße", "smorrebrod-strasse"],
  ["Żółć ×2", "zolc-2"],
];

it("turns accented letters into the plain ones in names", () => {
  for (const [typed, name] of CASES) {
    expect(memorySlug(typed)).toBe(name);
    expect(normalizeSessionName(typed)).toBe(name);
    expect(skillName(typed)).toBe(name);
    expect(nameSuggestion(typed)).toBe(name);
  }
});

it("has no name to offer for a title without a Latin letter or a number", () => {
  expect(memorySlug("リリース計画")).toBe("");
  expect(memorySlug("План №2")).toBe("2");
});
