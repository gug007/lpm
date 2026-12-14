import { Fragment, type MouseEvent, type ReactNode } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";

const URL_RE = /(https?:\/\/[^\s<>"'`]+)/g;

export function openExternal(e: MouseEvent<HTMLAnchorElement>, url: string) {
  e.preventDefault();
  BrowserOpenURL(url);
}

// A link in a message: a footnote's goes to its place in that message, anything
// else opens in the browser.
export function openLink(e: MouseEvent<HTMLAnchorElement>, url: string) {
  if (!url.startsWith("#")) return openExternal(e, url);
  e.preventDefault();
  const place = `[id="${CSS.escape(decodeURIComponent(url.slice(1)))}"]`;
  e.currentTarget.closest(".markdown-body")?.querySelector(place)?.scrollIntoView({ block: "center" });
}

// `text` with its web addresses blanked out, every other character in its place.
export const blankLinks = (text: string): string =>
  text.includes("http") ? text.replace(URL_RE, (url) => " ".repeat(url.length)) : text;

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
