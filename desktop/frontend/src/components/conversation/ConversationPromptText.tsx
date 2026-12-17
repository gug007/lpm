import { Fragment, type ReactNode } from "react";
import { linkAddress } from "../../conversation/linkAddress";
import { basename } from "../../path";
import { openExternal } from "../messageLinks";
import { splitByPaths } from "./answerPaths";
import { ConversationPathLink } from "./ConversationPathLink";

const URL_RE = /https?:\/\/[^\s<>"'`]+/g;

// A long path shows as its file's name, the whole of it on hover.
function shownPath(written: string): string {
  return (written.match(/[\\/]/g)?.length ?? 0) >= 2 ? basename(written) : written;
}

function withPaths(text: string): ReactNode {
  return splitByPaths(text).map((part, i) => {
    if (typeof part === "string") return <Fragment key={i}>{part}</Fragment>;
    const written = text.slice(part.start, part.end);
    return (
      <span key={i} title={written} className="font-mono text-[0.9em]">
        <ConversationPathLink path={part.path}>{shownPath(written)}</ConversationPathLink>
      </span>
    );
  });
}

// What the person wrote, with the pages and files it names opening on click.
export function ConversationPromptText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = linkAddress(m[0]);
    if (m.index > at) out.push(<Fragment key={at}>{withPaths(text.slice(at, m.index))}</Fragment>);
    out.push(
      <a
        key={m.index}
        href={url}
        title={url}
        onClick={(e) => openExternal(e, url)}
        className="text-[var(--accent-blue)] underline decoration-[color-mix(in_srgb,var(--accent-blue)_40%,transparent)] underline-offset-2 hover:decoration-[var(--accent-blue)]"
      >
        {url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
      </a>,
    );
    at = m.index + url.length;
  }
  if (at < text.length) out.push(<Fragment key={at}>{withPaths(text.slice(at))}</Fragment>);
  return <>{out}</>;
}
