interface HtmlNode {
  type: string;
  tagName?: string;
  value?: string;
  children?: HtmlNode[];
}

const isBreak = (node?: HtmlNode) => node?.type === "element" && node.tagName === "br";
const isNewline = (node: HtmlNode) => node.type === "text" && node.value === "\n";

function tidy(node: HtmlNode) {
  if (!node.children) return;
  node.children = node.children.filter((child, i, all) => !(isNewline(child) && isBreak(all[i - 1])));
  node.children.forEach(tidy);
}

// A hard break comes out as `<br>` and then a newline, which a paragraph that
// keeps its line breaks would draw as two.
export function rehypeBreaks() {
  return (tree: unknown) => tidy(tree as HtmlNode);
}
