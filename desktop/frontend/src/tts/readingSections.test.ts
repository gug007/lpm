// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { pageSpeech } from "./pageSpeech";
import { sectionsOf, trackSections, type ReadingSection } from "./readingSections";

function read(html: string) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.replaceChildren(root);
  const speech = pageSpeech(root);
  const sections = sectionsOf(speech);
  return { sections, parts: sections.map((s) => [s.name, speech.text.slice(s.start, s.end).trim().split("\n")]) };
}

const section = (name: string, start: number, level: number): ReadingSection => ({ name, start, end: 0, level });

describe("sectionsOf", () => {
  it("names each part after its heading, with the smaller headings in it", () => {
    const { parts } = read(
      "<h2>Plan</h2><h3>First <code>week</code></h3><p>One.</p><h3>Second</h3><p>Two.</p><h2>Risks</h2><p>Three.</p>",
    );
    expect(parts).toEqual([
      ["Plan", ["Plan", "First week", "One.", "Second", "Two."]],
      ["First week", ["First week", "One."]],
      ["Second", ["Second", "Two."]],
      ["Risks", ["Risks", "Three."]],
    ]);
  });

  it("has a part for what comes before the first heading", () => {
    const { parts } = read("<p>Hello.</p><h2>Plan</h2><p>One.</p>");
    expect(parts).toEqual([
      ["Introduction", ["Hello."]],
      ["Plan", ["Plan", "One."]],
    ]);
  });

  it("is one part without headings, and none without words", () => {
    expect(read("<p>Hello.</p>").sections).toHaveLength(1);
    expect(read("<pre>code</pre>").sections).toEqual([]);
  });
});

describe("trackSections", () => {
  const names = (sections: ReadingSection[], max?: number) => trackSections(sections, 1000, max).map((s) => s.name);

  it("isn't cut at a heading that follows another right away", () => {
    expect(names([section("Plan", 0, 2), section("First week", 5, 3), section("Second week", 400, 3)])).toEqual([
      "Plan",
      "Second week",
    ]);
  });

  it("keeps the top levels when there are too many, then none", () => {
    const sections = [section("A", 0, 2), section("a", 200, 3), section("B", 400, 2), section("b", 600, 3)];
    expect(names(sections, 4)).toEqual(["A", "a", "B", "b"]);
    expect(names(sections, 3)).toEqual(["A", "B"]);
    expect(names(sections, 1)).toEqual(["A"]);
  });
});
