import { SITE_URL } from "@/lib/links";
import { isElement, type MdElement, type MdNode } from "./read-tree";

type Context = {
  pageUrl: string;
  inList?: boolean;
  inTable?: boolean;
  inHeading?: boolean;
  mono?: boolean;
};

const HEADING = /^h([1-6])$/;
const LANGUAGES: Record<string, string> = { yml: "yaml", yaml: "yaml", json: "json", sh: "sh" };

const elements = (nodes: MdNode[]) => nodes.filter(isElement);
const isCard = (node: MdNode) => isElement(node) && node.tag === "a" && node.block;

function absolute(href: string, pageUrl: string): string {
  if (href.startsWith("#")) return `${pageUrl}${href}`;
  return new URL(href, `${SITE_URL}/`).toString();
}

const ALNUM = /[A-Za-z0-9]/;

// Escapes what Markdown would read as syntax, leaving the snake_case and
// brackets of ordinary prose alone: a bracket only makes a link before a
// parenthesis, and only a link reference otherwise, which the Markdown has none of.
function escapeText(text: string): string {
  const escaped = text
    .replace(/[\\`*<]/g, "\\$&")
    .replace(/_/g, (match, offset: number, whole: string) =>
      ALNUM.test(whole[offset - 1] ?? "") && ALNUM.test(whole[offset + 1] ?? "") ? match : "\\_",
    );
  return /\]\s*[([]|!\[/.test(escaped) ? escaped.replace(/[[\]]/g, "\\$&") : escaped;
}

const escapeBlockStart = (text: string) =>
  text.replace(/^(#{1,6} |>|[-+] )/, "\\$1").replace(/^(\d+)\. /, "$1\\. ");

function textOf(node: MdNode, inPre = false): string {
  if (!isElement(node)) return node;
  if (node.tag === "br") return "\n";
  const text = node.children.map((child) => textOf(child, inPre)).join("");
  return inPre && node.block && !text.endsWith("\n") ? `${text}\n` : text;
}

function codeSpan(text: string): string {
  const code = text.replace(/\s+/g, " ").trim();
  if (!code) return "";
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return longest ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}

function fenced(code: string, info = ""): string {
  const body = code.replace(/^\n+|\s+$/g, "");
  const longest = Math.max(2, ...(body.match(/`{3,}/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${info}\n${body}\n${fence}`;
}

function emphasis(marker: string, text: string): string {
  const [, lead, inner, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return inner ? `${lead}${marker}${inner}${marker}${trail}` : text;
}

function indent(text: string, pad: string): string {
  return text
    .split("\n")
    .map((line, i) => (i === 0 || !line ? line : pad + line))
    .join("\n");
}

const image = (src: string, alt: string | undefined, ctx: Context) =>
  `![${escapeText(alt ?? "")}](${absolute(src, ctx.pageUrl)})`;

function inline(nodes: MdNode[], ctx: Context): string {
  const merged: MdNode[] = [];
  for (const node of nodes) {
    const last = merged.length - 1;
    if (!isElement(node) && last >= 0 && !isElement(merged[last])) merged[last] += node;
    else merged.push(node);
  }
  return merged.map((node) => inlineNode(node, ctx)).join("");
}

function inlineNode(node: MdNode, ctx: Context): string {
  if (!isElement(node)) {
    const text = node.replace(/\s+/g, " ");
    if (!ctx.mono) return escapeText(text);
    return text.trim() ? text.replace(/\S[\s\S]*\S|\S/, codeSpan) : text;
  }
  if (node.block) return ` ${blocks([node], ctx).join(ctx.inTable ? "<br>" : " ")} `;

  const { tag, attrs, children } = node;
  if (tag === "br") return ctx.inTable ? "<br>" : "\n";
  if (tag === "img") return attrs.src ? image(attrs.src, attrs.alt, ctx) : "";
  if (tag === "code" || tag === "kbd" || (attrs.mono && !ctx.mono)) {
    const link = elements(children).some((child) => child.tag === "a");
    if (!link) return ctx.mono ? textOf(node) : codeSpan(textOf(node));
    return inline(children, { ...ctx, mono: true });
  }
  if (tag === "a" && attrs.href) {
    const text = ctx.mono ? codeSpan(textOf(node)) : inline(children, ctx).trim();
    if (!text) return "";
    if (ctx.inHeading && attrs.href.startsWith("#")) return text;
    return `[${text}](${absolute(attrs.href, ctx.pageUrl)})`;
  }
  if (tag === "strong" || tag === "b") return emphasis("**", inline(children, ctx));
  if (tag === "em" || tag === "i") return emphasis("*", inline(children, ctx));
  if (ctx.mono) return codeSpan(textOf(node));
  return inline(children, ctx);
}

const paragraph = (nodes: MdNode[], ctx: Context): string =>
  inline(nodes, ctx)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

function list(node: MdElement, ctx: Context): string[] {
  const items = elements(node.children).map((item) =>
    blocks(item.tag === "li" ? item.children : [item], { ...ctx, inList: true }),
  );
  const loose = items.some((item) => item.length > 1);
  const lines = items
    .filter((item) => item.length > 0)
    .map((item, i) => {
      const marker = node.tag === "ol" ? `${i + 1}. ` : "- ";
      return marker + indent(item.join("\n\n"), " ".repeat(marker.length));
    });
  return lines.length ? [lines.join(loose ? "\n\n" : "\n")] : [];
}

// A <dl> is a term and its description per row, so each row is a list item.
// Rows are <div>s holding a <dt> and a <dd>, or the bare pairs.
function definitions(node: MdElement, ctx: Context): string[] {
  const rows: { term?: MdElement; about?: MdElement }[] = [];
  for (const child of elements(node.children)) {
    if (child.tag === "div") {
      const parts = elements(child.children);
      rows.push({
        term: parts.find((part) => part.tag === "dt"),
        about: parts.find((part) => part.tag === "dd"),
      });
    } else if (child.tag === "dt") {
      rows.push({ term: child });
    } else if (child.tag === "dd" && rows.length > 0) {
      rows[rows.length - 1].about = child;
    }
  }
  const lines = rows.map(({ term, about }) => {
    const termText = term ? paragraph([{ ...term, block: false }], { ...ctx, inTable: true }) : "";
    const aboutText = about ? blocks(about.children, { ...ctx, inTable: true }).join(" ") : "";
    return `- ${term?.attrs.mono ? termText : `**${termText}**`}: ${aboutText}`;
  });
  return lines.length ? [lines.join("\n")] : [];
}

function table(node: MdElement, ctx: Context): string[] {
  const rows: MdElement[] = [];
  const collect = (parent: MdElement) => {
    for (const child of elements(parent.children)) {
      if (child.tag === "tr") rows.push(child);
      else if (["thead", "tbody", "tfoot"].includes(child.tag)) collect(child);
    }
  };
  collect(node);
  if (rows.length === 0) return [];
  const cell = (cellNode: MdElement) =>
    (cellNode.attrs.mono
      ? codeSpan(textOf(cellNode))
      : blocks(cellNode.children, { ...ctx, inTable: true }).join("<br>")
    )
      .replace(/\n/g, " ")
      .replace(/\|/g, "\\|") || " ";
  const cells = rows.map((row) =>
    elements(row.children)
      .filter((child) => child.tag === "td" || child.tag === "th")
      .map(cell),
  );
  const width = Math.max(...cells.map((row) => row.length));
  const line = (row: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => row[i] ?? " ").join(" | ")} |`;
  const [head, ...body] = cells;
  return [[line(head), line(head.map(() => "---")), ...body.map(line)].join("\n")];
}

function card(node: MdElement, ctx: Context): string {
  const [title, ...rest] = blocks(node.children, { ...ctx, inTable: true });
  if (!title) return "";
  const link = `[${title}](${absolute(node.attrs.href ?? "", ctx.pageUrl)})`;
  return rest.length ? `${link}: ${rest.join(" ")}` : link;
}

function block(node: MdElement, ctx: Context): string[] {
  const { tag, attrs, children } = node;
  const level = HEADING.exec(tag)?.[1];
  if (level) {
    const text = paragraph(children, { ...ctx, inHeading: true });
    if (!text) return [];
    return [ctx.inList || ctx.inTable ? emphasis("**", text) : `${"#".repeat(Number(level))} ${text}`];
  }
  if (ctx.inTable && tag !== "a") {
    const code = tag === "code" || tag === "pre" || tag === "kbd" || attrs.mono;
    return code ? [codeSpan(textOf(node))].filter(Boolean) : blocks(children, ctx);
  }

  switch (tag) {
    case "ul":
    case "ol":
      return list(node, ctx);
    case "dl":
      return definitions(node, ctx);
    case "table":
      return table(node, ctx);
    case "caption":
      return [];
    case "pre": {
      const language = attrs.language ?? LANGUAGES[attrs.filename?.split(".").pop() ?? ""] ?? "";
      const title = attrs.filename ? ` title="${attrs.filename}"` : "";
      return [fenced(textOf(node, true), `${language}${title}`)];
    }
    case "code":
      return [fenced(textOf(node, true))];
    case "blockquote":
      return [blocks(children, ctx).join("\n\n").replace(/^/gm, "> ").replace(/^> $/gm, ">")];
    case "hr":
      return ["---"];
    case "img":
      return attrs.src
        ? [image(attrs.src, attrs.alt, ctx)]
        : attrs.alt
          ? [`*${escapeText(attrs.alt)}*`]
          : [];
    case "a":
      return attrs.href ? [card(node, ctx)].filter(Boolean) : blocks(children, ctx);
  }

  const shown = children.filter((child) => isElement(child) || child.trim());
  if (shown.length > 1 && shown.every(isCard) && !ctx.inTable) {
    return [elements(shown).map((child) => `- ${card(child, ctx)}`).join("\n")];
  }
  return blocks(children, ctx);
}

// Each block of `nodes` as Markdown, with inline runs between blocks joined
// into paragraphs.
function blocks(nodes: MdNode[], ctx: Context): string[] {
  const out: string[] = [];
  let run: MdNode[] = [];
  const flush = () => {
    const text = paragraph(run, ctx);
    if (text) out.push(escapeBlockStart(text));
    run = [];
  };
  for (const node of nodes) {
    if (isElement(node) && node.block) {
      flush();
      out.push(...block(node, ctx));
    } else {
      run.push(node);
    }
  }
  flush();
  return out;
}

export function writeMarkdown(nodes: MdNode[], pageUrl: string): string {
  return `${blocks(nodes, { pageUrl }).join("\n\n")}\n`;
}
