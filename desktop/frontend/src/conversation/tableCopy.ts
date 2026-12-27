interface Placed {
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** The table at `node` of the Markdown `source`, out of the list or quote it's in. */
export function tableMarkdown(source: string, node: Placed | undefined): string {
  const { start, end } = node?.position ?? {};
  return source
    .slice(start?.offset ?? 0, end?.offset)
    .split("\n")
    .map((line) => line.replace(/^[\s>]+/, "").trimEnd())
    .join("\n");
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// A line break in a cell would start another row in a spreadsheet.
const wordsOf = (cell: HTMLTableCellElement) => cell.innerText.replace(/\s+/g, " ").trim();

/** What `table` shows, as the cells alone. */
export function tableHtml(table: HTMLTableElement): string {
  const rows = [...table.rows].map((row) => {
    const cells = [...row.cells].map((cell) => {
      const tag = cell.tagName.toLowerCase();
      return `<${tag}>${escaped(wordsOf(cell))}</${tag}>`;
    });
    return `<tr>${cells.join("")}</tr>`;
  });
  return `<table>${rows.join("")}</table>`;
}
