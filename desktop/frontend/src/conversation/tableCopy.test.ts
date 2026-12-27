// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { tableHtml, tableMarkdown } from "./tableCopy";

describe("copying a table", () => {
  it("hands over the Markdown it was written as", () => {
    const table = "| Page | Visits |\n|---|--:|\n| `/docs` | **18,420** |";
    const source = `Four pages:\n\n${table}\n\nDone.`;
    const start = source.indexOf("|");
    expect(tableMarkdown(source, { position: { start: { offset: start }, end: { offset: start + table.length } } })).toBe(table);
  });

  it("leaves out what a list or a quote puts before its lines", () => {
    const source = "> | A | B |\n> |---|---|\n>   | 1 | 2 |";
    expect(tableMarkdown(source, { position: { start: { offset: 2 }, end: { offset: source.length } } })).toBe(
      "| A | B |\n|---|---|\n| 1 | 2 |",
    );
  });

  it("gives a spreadsheet one value a cell", () => {
    const table = document.createElement("table");
    table.innerHTML =
      "<thead><tr><th>Page</th><th>Share</th></tr></thead><tbody><tr><td><code>a &lt; b</code></td><td>31%</td></tr></tbody>";
    expect(tableHtml(table)).toBe(
      "<table><tr><th>Page</th><th>Share</th></tr><tr><td>a &lt; b</td><td>31%</td></tr></table>",
    );
  });
});
