// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { findMatches, findNeedle, type FindHow } from "./findMatches";

function found(html: string, query: string): string[] {
  const root = document.createElement("div");
  root.innerHTML = html;
  return findMatches(root, findNeedle(query)).ranges().map((range) => {
    const { startContainer: from, startOffset, endContainer: to, endOffset } = range;
    if (from === to) return (from as Text).data.slice(startOffset, endOffset);
    return `${(from as Text).data.slice(startOffset)}|${(to as Text).data.slice(0, endOffset)}`;
  });
}

it("finds a phrase that runs from words into code or bold, once", () => {
  const line = "<p>Astro site with MDX content in <code>src/content/docs</code>, custom <strong>components</strong> in <code>src</code></p>";
  expect(found(line, "content in src")).toEqual(["content in |src"]);
  expect(found(line, "docs, custom comp")).toEqual(["docs|comp"]);
  expect(found(line, "SRC")).toEqual(["src", "src"]);
});

it("never joins two paragraphs, rows, cells or lines", () => {
  expect(found("<p>one</p><p>two</p>", "one two")).toEqual([]);
  expect(found("<p>one</p><p>two</p>", "onetwo")).toEqual([]);
  expect(found("<ul><li>one <ul><li>two</li></ul></li></ul>", "one two")).toEqual([]);
  expect(found("<table><tr><td>one </td><td>two</td></tr></table>", "one two")).toEqual([]);
  expect(found("one <br>two", "one two")).toEqual([]);
  expect(found("<pre><code><span>one</span>\n<span>two</span></code></pre>", "one two")).toEqual([]);
});

it("reads code split into its colours, and words wrapped in the source, as one line", () => {
  expect(found("<pre><code><span>const</span> <span>a</span>=<span>1</span></code></pre>", "const a=1")).toEqual(["const|1"]);
  expect(found("<p>goes on\nover here</p>", "on over")).toEqual(["on\nover"]);
  expect(found("<p>a\u00a0b</p>", "a b")).toEqual(["a\u00a0b"]);
});

it("takes parts set apart by a gap as words apart", () => {
  expect(found('<div class="flex gap-2"><span>Read</span><span>package.json</span></div>', "read package")).toEqual(["Read|package"]);
  expect(found('<div class="flex"><span>src/</span><span>a.ts</span></div>', "src/a.ts")).toEqual(["src/|a.ts"]);
});

it("leaves out what find skips, without joining what's around it", () => {
  expect(found("<p>one <span data-find-skip>and </span>two</p>", "and")).toEqual([]);
  expect(found("<p>one <span data-find-skip>and </span>two</p>", "one two")).toEqual([]);
});

it("keeps its place past letters that grow in lower case", () => {
  expect(found("<p>İİ then <b>here</b></p>", "then here")).toEqual(["then |here"]);
});

it("looks for a pattern or the words as they're written, when asked", () => {
  const root = document.createElement("div");
  root.innerHTML = "<p>Rails on <b>rails</b></p><pre>bin/rails s\nbin/dev</pre>";
  const texts = (needle: string, how: FindHow) => findMatches(root, needle, how).ranges().map(String);
  expect(texts("rails", { matchCase: true })).toEqual(["rails", "rails"]);
  expect(texts("Rails", { matchCase: true })).toEqual(["Rails"]);
  expect(texts("", { pattern: /^bin\/\w+/gm })).toEqual(["bin/rails", "bin/dev"]);
  expect(texts("", { pattern: /x*/g })).toEqual([]);
});
