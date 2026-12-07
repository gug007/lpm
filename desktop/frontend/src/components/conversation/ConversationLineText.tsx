import { tokenStyle, type Token } from "../../highlight";
import type { Span } from "../../conversation/diffFold";

// The tokens' pieces in [from, to) of their line.
function slice(tokens: Token[], from: number, to: number): Token[] {
  const out: Token[] = [];
  let at = 0;
  for (const token of tokens) {
    const end = at + token.content.length;
    const content = token.content.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (content) out.push({ ...token, content });
    at = end;
  }
  return out;
}

const paint = (tokens: Token[]) =>
  tokens.map((token, i) => {
    const style = tokenStyle(token);
    return style ? (
      <span key={i} className="code-token" style={style}>
        {token.content}
      </span>
    ) : (
      token.content
    );
  });

// A line of code in its syntax colours when `tokens` has them, with the part of
// it `span` says changed marked `mark`.
export function ConversationLineText({
  text,
  tokens,
  span,
  mark,
}: {
  text: string;
  tokens?: Token[];
  span?: Span;
  mark: string;
}) {
  const pieces = tokens && tokens.map((token) => token.content).join("") === text ? tokens : [{ content: text }];
  if (!span) return <>{paint(pieces)}</>;
  return (
    <>
      {paint(slice(pieces, 0, span[0]))}
      <span className={mark}>{paint(slice(pieces, span[0], span[1]))}</span>
      {paint(slice(pieces, span[1], text.length))}
    </>
  );
}
