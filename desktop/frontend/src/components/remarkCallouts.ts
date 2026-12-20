import type { Root } from "mdast";
import type { Options as Schema } from "rehype-sanitize";

export const CALLOUT_KINDS = ["note", "tip", "important", "warning", "caution"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export const CALLOUT_LABEL: Record<CalloutKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

const ALERT_RE = /^\[!(note|tip|important|warning|caution)\][ \t]*([^\n]*)\n?/i;
const LABELS: Record<string, CalloutKind> = {
  note: "note",
  tip: "tip",
  important: "important",
  warning: "warning",
  caution: "caution",
  danger: "caution",
};
const LABEL_RE = /^(note|tip|important|warning|caution|danger)\s*:?\s*$/i;
const LABEL_TEXT_RE = /^(note|tip|important|warning|caution|danger)\s*:\s*/i;
const COLON_RE = /^\s*:/;
const LEAD_RE = /^\s*:?\s*/;
const WARNING_SIGN_RE = /^⚠️?\s*/;

const textOf = (node: MdNode): string =>
  node.value ?? (node.children ?? []).map(textOf).join("");

const label = (kind: CalloutKind): MdNode[] => [
  { type: "strong", data: { hProperties: { dataCalloutLabel: kind } }, children: [{ type: "text", value: CALLOUT_LABEL[kind] }] },
  { type: "text", value: " " },
];

const callout = (kind: CalloutKind, children: MdNode[]): MdNode => ({
  type: "blockquote",
  data: { hName: "aside", hProperties: { dataCallout: kind } },
  children,
});

// `schema` letting through what a callout is made of, for a view that sanitizes.
export const allowCallouts = (schema: Schema): Schema => ({
  ...schema,
  tagNames: [...(schema.tagNames ?? []), "aside"],
  attributes: {
    ...schema.attributes,
    aside: [["dataCallout", ...CALLOUT_KINDS]],
    strong: [["dataCalloutLabel", ...CALLOUT_KINDS]],
  },
});

// The words a paragraph opens with, taken off: `**Warning:**`, `**Warning**:`,
// `Warning:` or the warning sign. What's left starts the callout's own words.
function openingLabel(paragraph: MdNode): CalloutKind | null {
  const [first, second] = paragraph.children ?? [];
  if (!first) return null;
  if (first.type === "strong" && LABEL_RE.test(textOf(first))) {
    const said = textOf(first);
    const kind = LABELS[said.replace(/[\s:]/g, "").toLowerCase()];
    if (!said.includes(":") && !(second?.type === "text" && COLON_RE.test(second.value ?? ""))) return null;
    paragraph.children!.shift();
    if (second?.type === "text") second.value = (second.value ?? "").replace(LEAD_RE, "");
    return kind;
  }
  if (first.type !== "text") return null;
  const value = first.value ?? "";
  const named = LABEL_TEXT_RE.exec(value);
  if (named) {
    first.value = value.slice(named[0].length);
    return LABELS[named[1].toLowerCase()];
  }
  const sign = WARNING_SIGN_RE.exec(value);
  if (sign) {
    first.value = value.slice(sign[0].length);
    return "warning";
  }
  return null;
}

function capitalized(paragraph: MdNode) {
  const first = paragraph.children?.[0];
  if (first?.type === "text" && first.value) first.value = first.value[0].toUpperCase() + first.value.slice(1);
}

// A GitHub alert, `> [!WARNING]` with the words after it in the quote, and any
// on the marker's own line as its title.
function alert(quote: MdNode): MdNode | null {
  const first = quote.children?.[0];
  const text = first?.type === "paragraph" ? first.children?.[0] : undefined;
  const marker = text?.type === "text" ? ALERT_RE.exec(text.value ?? "") : null;
  if (!first || !text || !marker) return null;
  const kind = marker[1].toLowerCase() as CalloutKind;
  const title = marker[2].trim();
  text.value = (text.value ?? "").slice(marker[0].length);
  const rest = (first.children ?? []).filter((child) => child.type !== "text" || child.value);
  if (rest[0]?.type === "break") rest.shift();
  const opening: MdNode[] = label(kind);
  if (title) opening.push({ type: "strong", children: [{ type: "text", value: title }] }, { type: "break" });
  const body = quote.children!.slice(1);
  if (rest.length > 0) return callout(kind, [{ type: "paragraph", children: [...opening, ...rest] }, ...body]);
  const next = body[0];
  if (next?.type === "paragraph") {
    next.children = [...opening, ...(next.children ?? [])];
    return callout(kind, body);
  }
  return callout(kind, [{ type: "paragraph", children: opening }, ...body]);
}

// GitHub's five alerts as callouts, a kind's name in its colour at the start of
// its words. `labels` also takes a paragraph that opens with a kind's name and a
// colon, as an agent writes one in a reply; a list item that does stays in its list.
export function remarkCallouts(options: { labels?: boolean } = {}) {
  return (tree: Root) => {
    const root = tree as unknown as MdNode;
    root.children = (root.children ?? []).map((node) => {
      if (node.type === "blockquote") return alert(node) ?? node;
      if (!options.labels || node.type !== "paragraph") return node;
      const kind = openingLabel(node);
      if (!kind) return node;
      capitalized(node);
      node.children = [...label(kind), ...(node.children ?? [])];
      return callout(kind, [node]);
    });
  };
}
