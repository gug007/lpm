import {
  Fragment,
  isValidElement,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { FieldTable, fieldId, type Field } from "@/components/config/field-table";

// `id` is the heading's, or null for what comes before the first one.
export type PageSection = { id: string | null; title: string; text: string };

type Props = Record<string, unknown> & { children?: ReactNode };
type Section = { id: string | null; title: string; prose: string[]; code: string[] };

const CLIENT_COMPONENT = Symbol.for("react.client.reference");
// Elements whose text runs on from the words before them.
const INLINE = new Set(["a", "abbr", "b", "code", "em", "i", "kbd", "span", "strong"]);
const WORDLESS = new Set(["button", "h1", "script", "style", "svg"]);

const isPromise = (value: unknown): value is Promise<ReactNode> =>
  typeof (value as Promise<ReactNode> | null)?.then === "function";

const isIterable = (value: unknown): value is Iterable<ReactNode> =>
  typeof value === "object" && value !== null && Symbol.iterator in value;

// A space left before punctuation goes, but not the one before ".env".
const tidy = (parts: string[]) =>
  parts
    .join("")
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?)]+)(?= |$)/g, "$1")
    .trim();

// Reads a docs page the way React would render it, down to its words, and
// splits them at the headings and the fields a link can point to. Client components can't run
// here, so only the text they are handed counts.
export async function pageSections(Page: ComponentType): Promise<PageSection[]> {
  let section: Section = { id: null, title: "", prose: [], code: [] };
  const sections = [section];
  let out = section.prose;

  async function read(node: ReactNode): Promise<void> {
    if (isPromise(node)) return read(await node);
    if (typeof node === "string" || typeof node === "number") {
      out.push(String(node));
    } else if (isValidElement(node)) {
      await readElement(node as ReactElement<Props>);
    } else if (isIterable(node)) {
      for (const child of node) await read(child);
    }
  }

  // What `node` says goes to `words`, and what follows to the section again.
  async function readInto(words: string[], node: ReactNode): Promise<void> {
    out = words;
    await read(node);
    out = section.prose;
  }

  // Each field is a section of its own, so a search for one opens its row.
  async function readFields(fields: Field[]): Promise<void> {
    const around = section;
    for (const { name, description } of fields) {
      section = { id: fieldId(name), title: name, prose: [], code: [] };
      sections.push(section);
      await readInto(section.prose, description);
    }
    section = around;
    out = section.prose;
  }

  async function readElement({ type, props }: ReactElement<Props>): Promise<void> {
    if (props["aria-hidden"] || props.role === "img") return;

    if ((type as unknown) === Fragment) return read(props.children);
    if (type === FieldTable) return readFields(props.fields as Field[]);
    if (typeof type === "function") {
      if ((type as { $$typeof?: symbol }).$$typeof !== CLIENT_COMPONENT) {
        return read((type as (props: Props) => ReactNode)(props));
      }
      if (typeof props.prompt === "string") out.push(` ${props.prompt} `);
      return read(props.children);
    }
    if (typeof type !== "string" || WORDLESS.has(type)) return;

    if ((type === "h2" || type === "h3") && typeof props.id === "string") {
      const title: string[] = [];
      await readInto(title, props.children);
      section = { id: props.id, title: tidy(title), prose: [], code: [] };
      sections.push(section);
      out = section.prose;
    } else if (type === "pre") {
      await readInto(section.code, [props.children, " "]);
    } else if (INLINE.has(type)) {
      await read(props.children);
    } else {
      out.push(" ");
      await read(props.children);
      out.push(" ");
    }
  }

  await read(<Page />);
  // Commands and YAML last, so a result quotes the sentence about them.
  return sections.map(({ id, title, prose, code }) => ({
    id,
    title,
    text: tidy([...prose, " ", ...code]),
  }));
}
