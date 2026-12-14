import { Fragment, type ReactNode } from "react";
import { tokenStyle, type Token } from "../highlight";
import type { CodePath } from "./codeRun";
import { renderWithLinks } from "./messageLinks";

// The words of a line from `from` to `to`, each token in its colour.
function words(tokens: Token[] | string, from: number, to: number): ReactNode {
  if (typeof tokens === "string") return renderWithLinks(tokens.slice(from, to));
  const out: ReactNode[] = [];
  let at = 0;
  for (const [i, token] of tokens.entries()) {
    const start = at;
    at += token.content.length;
    if (at <= from || start >= to) continue;
    const text = token.content.slice(Math.max(from - start, 0), Math.min(to, at) - start);
    out.push(
      <span key={i} className="code-token" style={tokenStyle(token)}>
        {renderWithLinks(text)}
      </span>,
    );
  }
  return out;
}

// One line of a code block, as plain words or its coloured tokens, with the web
// addresses and the files it names as links. A file's name keeps its colours.
export function MessageCodeLine({ tokens, paths }: { tokens: Token[] | string; paths?: CodePath[] }) {
  const text = typeof tokens === "string" ? tokens : tokens.map((t) => t.content).join("");
  if (!paths?.length) return <>{words(tokens, 0, text.length)}</>;
  const out: ReactNode[] = [];
  let at = 0;
  for (const path of paths) {
    if (path.start > at) out.push(<Fragment key={`w${at}`}>{words(tokens, at, path.start)}</Fragment>);
    out.push(<Fragment key={`p${path.start}`}>{path.link(words(tokens, path.start, path.end))}</Fragment>);
    at = path.end;
  }
  if (at < text.length) out.push(<Fragment key={`w${at}`}>{words(tokens, at, text.length)}</Fragment>);
  return <>{out}</>;
}
