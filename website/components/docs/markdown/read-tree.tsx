import {
  Fragment,
  isValidElement,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { STAND_INS } from "./stand-ins";

export type MdElement = {
  tag: string;
  block: boolean;
  attrs: {
    href?: string;
    src?: string;
    alt?: string;
    filename?: string;
    language?: string;
    mono?: boolean;
  };
  hasTable: boolean;
  children: MdNode[];
};

export type MdNode = string | MdElement;

type Props = Record<string, unknown> & { children?: ReactNode };
type Visibility = "always" | "never" | "phone" | "wide";
type Shown = { node: MdNode; shown: Visibility };

const CLIENT_REFERENCE = Symbol.for("react.client.reference");
const FORWARD_REF = Symbol.for("react.forward_ref");
const MEMO = Symbol.for("react.memo");

const SKIPPED = new Set(["button", "input", "script", "style", "svg", "template", "textarea"]);
const BLOCK_TAGS = new Set([
  "article", "aside", "blockquote", "caption", "dd", "details", "div", "dl", "dt",
  "figcaption", "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header",
  "hr", "li", "main", "nav", "ol", "p", "pre", "section", "summary", "table",
  "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);
const BLOCK_DISPLAY = new Set(["block", "flex", "grid", "table", "flow-root", "list-item"]);
const INLINE_DISPLAY = new Set(["inline", "inline-block", "inline-flex", "inline-grid"]);
const BREAKPOINT = /^(sm|md|lg|xl|2xl|min-\[[^\]]+\]):(.+)$/;

const isPromise = (value: unknown): value is Promise<ReactNode> =>
  typeof (value as Promise<ReactNode> | null)?.then === "function";

const isIterable = (value: unknown): value is Iterable<ReactNode> =>
  typeof value === "object" && value !== null && Symbol.iterator in value;

export const isElement = (node: MdNode): node is MdElement => typeof node !== "string";

const str = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

function visibility(classes: string[]): Visibility {
  const shownFrom = classes.some((c) => {
    const display = BREAKPOINT.exec(c)?.[2];
    return display !== undefined && (BLOCK_DISPLAY.has(display) || INLINE_DISPLAY.has(display));
  });
  if (classes.includes("hidden")) return shownFrom ? "wide" : "never";
  if (classes.some((c) => BREAKPOINT.exec(c)?.[2] === "hidden")) return "phone";
  return "always";
}

function isBlock(tag: string, classes: string[]): boolean {
  for (const c of classes) {
    if (BLOCK_DISPLAY.has(c)) return true;
    if (INLINE_DISPLAY.has(c)) return false;
  }
  return BLOCK_TAGS.has(tag);
}

// The Markdown follows what a phone shows, since the wider layouts only add
// the live previews it can't carry, except that a table beats the cards a
// phone gets in its place.
function pickLayout(nodes: Shown[]): MdNode[] {
  const wideTable = nodes.some(({ node, shown }) => shown === "wide" && isElement(node) && node.hasTable);
  return nodes
    .filter(({ node, shown }) => {
      if (shown === "wide") return isElement(node) && node.hasTable;
      if (shown === "phone") return !wideTable;
      return true;
    })
    .map(({ node }) => node);
}

// Reads a docs page the way React would render it on the server, into a tree
// of the elements that carry its words. Client components can't run here, so
// each one the docs use has a stand-in in ./stand-ins, and one without fails
// the build rather than vanish from the Markdown.
export async function readTree(Page: ComponentType): Promise<MdNode[]> {
  async function read(node: ReactNode, out: Shown[]): Promise<void> {
    if (isPromise(node)) return read(await node, out);
    if (typeof node === "string" || typeof node === "number") {
      out.push({ node: String(node), shown: "always" });
    } else if (isValidElement(node)) {
      await readElement(node as ReactElement<Props>, out);
    } else if (isIterable(node)) {
      for (const child of node) await read(child, out);
    }
  }

  async function children(node: ReactNode): Promise<MdNode[]> {
    const out: Shown[] = [];
    await read(node, out);
    return pickLayout(out);
  }

  async function readElement(
    { type, props }: ReactElement<Props>,
    out: Shown[],
  ): Promise<void> {
    if (props["aria-hidden"] === true || props["aria-hidden"] === "true" || props.hidden === true) return;
    if ((type as unknown) === Fragment) return read(props.children, out);

    const standIn = STAND_INS.get(type);
    if (standIn) return read(standIn(props), out);

    if (typeof type === "function") {
      const { $$typeof, $$id, name } = type as { $$typeof?: symbol; $$id?: string; name?: string };
      if ($$typeof === CLIENT_REFERENCE) {
        throw new Error(
          `${$$id ?? name} is a client component, so the docs' Markdown can't render it: ` +
            "give it a stand-in in components/docs/markdown/stand-ins.tsx",
        );
      }
      return read((type as (props: Props) => ReactNode)(props), out);
    }
    if (typeof type === "object" && type !== null) {
      const wrapper = type as {
        $$typeof?: symbol;
        render?: (props: Props, ref: null) => ReactNode;
        type?: unknown;
      };
      if (wrapper.$$typeof === FORWARD_REF && wrapper.render) {
        return read(wrapper.render(props, null), out);
      }
      if (wrapper.$$typeof === MEMO) {
        return readElement({ type: wrapper.type, props } as ReactElement<Props>, out);
      }
      return read(props.children, out);
    }
    if (typeof type !== "string" || SKIPPED.has(type)) return;

    const classes = str(props.className)?.split(/\s+/) ?? [];
    const shown = visibility(classes);
    if (shown === "never") return;

    if (props.role === "img") {
      const label = str(props["aria-label"]);
      if (label) {
        const image = { tag: "img", block: true, attrs: { alt: label }, hasTable: false, children: [] };
        out.push({ node: image, shown });
      }
      return;
    }

    const kids = await children(props.children);
    const element: MdElement = {
      tag: type,
      block: isBlock(type, classes) || kids.some((kid) => isElement(kid) && kid.block),
      attrs: {
        href: str(props.href),
        src: str(props.src),
        alt: str(props.alt),
        filename: str(props["data-filename"]),
        language: str(props["data-language"]),
        mono: classes.includes("font-mono"),
      },
      hasTable: type === "table" || kids.some((kid) => isElement(kid) && kid.hasTable),
      children: kids,
    };
    out.push({ node: element, shown });
  }

  return children(<Page />);
}
