import type { Root } from "mdast";

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

// Words that say a list is what to do next, rather than what was done.
const LEAD_IN =
  /\b(next steps?|next up|follow[- ]?ups?|suggest\w*|recommend\w*|could also|you (?:might|may|could)|want me to|would you like|shall I|should I|options?|ideas?|consider|from here|if you(?:'d| would)? like)\b/i;
// A closing question that offers the list above it points back at it; one that
// asks about something else ("Should I show it in the cart too?") leaves a list
// of what was done as it is.
const POINTS_BACK = /\b(these|those|them|either|any|which|both|all of|one of|the above)\b/i;
const MAX_ITEMS = 8;
const MAX_CHARS = 300;

function textOf(node: MdNode): string {
  if (node.type === "inlineCode") return `\`${node.value ?? ""}\``;
  if (node.value !== undefined) return node.value;
  if (node.type === "break") return " ";
  const parts = (node.children ?? []).map(textOf);
  return node.type === "listItem" ? parts.join(" ") : parts.join("");
}

const plain = (item: MdNode) => textOf(item).replace(/\s+/g, " ").trim();

// The list a reply ends on when it's a list of next steps: its last block, or
// the one before a closing question, under words that offer them. A list with
// lists or code in its items is the reply's own matter, not steps to pick.
export function followUpList(blocks: MdNode[]): MdNode | null {
  const last = blocks.at(-1);
  const asks = last?.type === "paragraph" && plain(last).endsWith("?");
  const at = asks ? blocks.length - 2 : blocks.length - 1;
  const list = blocks[at];
  if (list?.type !== "list") return null;
  const items = list.children ?? [];
  if (items.length === 0 || items.length > MAX_ITEMS) return null;
  if (items.some((item) => item.children?.some((child) => child.type !== "paragraph"))) return null;
  const lead = blocks[at - 1];
  const leads = (lead?.type === "paragraph" || lead?.type === "heading") && LEAD_IN.test(plain(lead));
  const offers = asks && LEAD_IN.test(plain(last)) && POINTS_BACK.test(plain(last));
  return leads || offers ? list : null;
}

// Marks each item of the list of next steps a reply ends on with its words, for
// the component that offers to ask for it.
export function remarkFollowUps() {
  return (tree: Root) => {
    const list = followUpList((tree as unknown as MdNode).children ?? []);
    for (const item of list?.children ?? []) {
      const text = plain(item);
      if (!text || text.length > MAX_CHARS) continue;
      item.data = { ...item.data, hProperties: { dataFollowUp: text } };
    }
  };
}
