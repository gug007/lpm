import { Fragment, type MouseEvent, type ReactNode } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";

const URL_RE = /(https?:\/\/[^\s<>"'`]+)/g;

export function openExternal(e: MouseEvent<HTMLAnchorElement>, url: string) {
  e.preventDefault();
  BrowserOpenURL(url);
}

// `text` with the web addresses in it as links that open in the browser.
export function renderWithLinks(text: string, plain: (text: string) => ReactNode = (t) => t): ReactNode {
  if (!text.includes("http")) return plain(text);
  const parts = text.split(URL_RE);
  if (parts.length === 1) return plain(text);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <a
        key={i}
        href={part}
        onClick={(e) => openExternal(e, part)}
        className="underline"
        style={{ color: "inherit" }}
      >
        {part}
      </a>
    ) : (
      <Fragment key={i}>{plain(part)}</Fragment>
    ),
  );
}
