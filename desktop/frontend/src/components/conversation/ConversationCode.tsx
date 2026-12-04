import type { ComponentProps, ComponentType, ReactNode } from "react";
import type { ExtraProps } from "react-markdown";
import { INLINE_CODE_CLASS, isInlineCode, markdownComponents } from "../MessageMarkdown";
import { renderWithLinks } from "../messageLinks";
import { spacedPath, splitByPaths, type AnswerPath } from "./answerPaths";
import { ConversationPathLink } from "./ConversationPathLink";
import { useIsFile } from "./useIsFile";

type CodeProps = ComponentProps<"code"> & ExtraProps;

const MarkdownCode = markdownComponents.code as ComponentType<CodeProps>;

const linkPaths = (text: string): ReactNode =>
  renderWithLinks(text, (plain) =>
    splitByPaths(plain).map((part) =>
      typeof part === "string" ? (
        part
      ) : (
        <ConversationPathLink key={part.start} path={part.path}>
          {plain.slice(part.start, part.end)}
        </ConversationPathLink>
      ),
    ),
  );

// A span that is one path with spaces in it, once the disk says it's a file.
function useSpacedPath(text: string): AnswerPath | null {
  const spaced = text ? spacedPath(text) : null;
  return useIsFile(spaced?.raw ?? "", false) ? spaced : null;
}

// Code in an agent's answer, where the paths in a span open as they would from
// the terminal. A block is the chat's own.
export function ConversationCode({ node, ...props }: CodeProps) {
  const raw = String(props.children ?? "");
  const inline = isInlineCode(raw, props.className);
  const spaced = useSpacedPath(inline ? raw : "");
  if (!inline) return <MarkdownCode node={node} {...props} />;
  const { children: _children, className: _className, ...rest } = props;
  return (
    <code className={INLINE_CODE_CLASS} {...rest}>
      {spaced ? <ConversationPathLink path={spaced}>{raw}</ConversationPathLink> : linkPaths(raw)}
    </code>
  );
}
