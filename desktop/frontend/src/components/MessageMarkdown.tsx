import { createContext, memo, useContext } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import { isCalloutKind } from "./calloutLooks";
import { codeInfo } from "./codeBlockInfo";
import { AGENT_PLUGINS } from "./markdownPlugins";
import { MessageCallout } from "./MessageCallout";
import { MessageCalloutLabel } from "./MessageCalloutLabel";
import { MessageCodeBlock } from "./MessageCodeBlock";
import { openLink, renderWithLinks } from "./messageLinks";
import { OWN_DIRECTION } from "./ownDirection";
import { rehypeBreaks } from "./rehypeBreaks";

interface MessageMarkdownProps {
  /** 1-based source line being read aloud, tinted while it plays. */
  speakingLine?: number | null;
  text: string;
  /** In place of the chat's own, for a view that renders some elements its way. */
  components?: Components;
  /** An agent's words by default. */
  remarkPlugins?: Options["remarkPlugins"];
  /** HTML in the text stays as its tags by default. */
  rehypePlugins?: Options["rehypePlugins"];
}

const REHYPE_PLUGINS: Options["rehypePlugins"] = [rehypeBreaks];

/// The source line currently being read aloud, or null. Passed by context
/// rather than prop because `components` is a module-level map that
/// react-markdown owns — it never sees this component's props.
const SpeakingLineContext = createContext<number | null>(null);

/// Blocks carry their source position, so the one being spoken can be tinted
/// without changing how the markdown is parsed or rendered.
function useIsSpeaking(node: unknown): boolean {
  const speaking = useContext(SpeakingLineContext);
  return coversLine(node, speaking);
}

function coversLine(node: unknown, speaking: number | null): boolean {
  if (speaking == null) return false;
  const start = (node as { position?: { start?: { line?: number }; end?: { line?: number } } })
    ?.position;
  const from = start?.start?.line;
  const to = start?.end?.line ?? from;
  return from != null && to != null && speaking >= from && speaking <= to;
}

const SPEAKING_CLASS = " rounded bg-[var(--accent-blue)]/15 transition-colors";

/// Called from inside the `components` map, which react-markdown invokes as
/// React components — so the context read is a legal hook call.
function speakingClass(node: unknown): string {
  return useIsSpeaking(node) ? SPEAKING_CLASS : "";
}

/// A task list item ("- [x] Done") is its checkbox, which hangs where the
/// bullet would, so its words line up with the list's other items. A hook, as
/// `speakingClass` is.
export function itemClass(className: string | undefined, node: unknown): string {
  const task = className?.includes("task-list-item") ? " list-none" : "";
  return `my-0.5${task}${speakingClass(node)}`;
}

export const MessageMarkdown = memo(function MessageMarkdown({
  text,
  speakingLine = null,
  components = markdownComponents,
  remarkPlugins = AGENT_PLUGINS,
  rehypePlugins = REHYPE_PLUGINS,
}: MessageMarkdownProps) {
  return (
    <div className="markdown-body select-text text-sm text-[var(--text-primary)]">
      <SpeakingLineContext.Provider value={speakingLine}>
        <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
          {text}
        </ReactMarkdown>
      </SpeakingLineContext.Provider>
    </div>
  );
});

export const INLINE_CODE_CLASS =
  "select-text rounded bg-[var(--bg-hover)] px-1 py-0.5 font-mono text-[12px] text-[var(--text-primary)]";

const SMALL_HEADING = `${OWN_DIRECTION} mb-1 mt-2.5 text-sm font-semibold text-[var(--text-secondary)]`;

export const isInlineCode = (raw: string, className: string | undefined) =>
  !/\n/.test(raw) && !(className ?? "").startsWith("language-");

export const markdownComponents: Components = {
  code({ className, children, node, ...rest }) {
    const raw = String(children ?? "");
    if (isInlineCode(raw, className)) {
      return (
        <code className={INLINE_CODE_CLASS} {...rest}>
          {renderWithLinks(raw)}
        </code>
      );
    }
    const { lang, file } = codeInfo(className, (node?.data as { meta?: string } | undefined)?.meta);
    return <MessageCodeBlock code={raw.replace(/\n$/, "")} lang={lang} file={file} />;
  },
  pre({ children }) {
    return <>{children}</>;
  },
  a({ children, href, node: _node, ...rest }) {
    // An address that isn't safe to open comes here empty, and an empty link
    // reloads the app.
    if (!href) return <>{children}</>;
    return (
      <a
        href={href}
        onClick={(e) => openLink(e, href)}
        className="text-[var(--accent-blue,#3b82f6)] underline hover:opacity-80"
        {...rest}
      >
        {children}
      </a>
    );
  },
  p({ children, node }) {
    return (
      <p className={`${OWN_DIRECTION} my-1 whitespace-pre-wrap break-words${speakingClass(node)}`}>{children}</p>
    );
  },
  ul({ children }) {
    return (
      <ul dir="auto" className="my-1 list-disc ps-5">
        {children}
      </ul>
    );
  },
  ol({ children, start }) {
    return (
      <ol dir="auto" start={start} className="my-1 list-decimal ps-5">
        {children}
      </ol>
    );
  },
  li({ children, node, className, id }) {
    return (
      <li id={id} className={itemClass(className, node)}>
        {children}
      </li>
    );
  },
  input({ node: _node, ...props }) {
    if (props.type !== "checkbox") return <input {...props} />;
    return <input {...props} className="-ms-[18px] me-[5px] align-[-1px] accent-[var(--accent-blue)]" />;
  },
  h1({ children, node }) {
    return <h1 className={`${OWN_DIRECTION} my-2 text-base font-semibold${speakingClass(node)}`}>{children}</h1>;
  },
  h2({ children, node }) {
    return <h2 className={`${OWN_DIRECTION} my-2 text-[15px] font-semibold${speakingClass(node)}`}>{children}</h2>;
  },
  h3({ children, node }) {
    return <h3 className={`${OWN_DIRECTION} my-1 text-sm font-semibold${speakingClass(node)}`}>{children}</h3>;
  },
  h4({ children, node }) {
    return <h4 className={`${SMALL_HEADING}${speakingClass(node)}`}>{children}</h4>;
  },
  h5({ children, node }) {
    return <h5 className={`${SMALL_HEADING}${speakingClass(node)}`}>{children}</h5>;
  },
  h6({ children, node }) {
    return <h6 className={`${SMALL_HEADING}${speakingClass(node)}`}>{children}</h6>;
  },
  aside({ children, node: _node, ...props }) {
    const kind = (props as Record<string, unknown>)["data-callout"];
    if (isCalloutKind(kind)) return <MessageCallout kind={kind}>{children}</MessageCallout>;
    return <aside {...props}>{children}</aside>;
  },
  strong({ children, node: _node, ...props }) {
    const kind = (props as Record<string, unknown>)["data-callout-label"];
    if (isCalloutKind(kind)) return <MessageCalloutLabel kind={kind} />;
    return <strong {...props}>{children}</strong>;
  },
  blockquote({ children }) {
    return (
      <blockquote dir="auto" className="my-1 border-s-2 border-[var(--border)] ps-3 text-[var(--text-secondary)]">
        {children}
      </blockquote>
    );
  },
  table({ children }) {
    return (
      <div className="my-2 overflow-x-auto">
        <table className="border-collapse text-xs">{children}</table>
      </div>
    );
  },
  th({ children, style }) {
    return (
      <th dir="auto" style={style} className="border border-[var(--border)] px-2 py-1 text-start font-semibold">
        {children}
      </th>
    );
  },
  td({ children, style }) {
    return (
      <td dir="auto" style={style} className="border border-[var(--border)] px-2 py-1">
        {children}
      </td>
    );
  },
  hr() {
    return <hr className="my-2 border-[var(--border)]" />;
  },
};
