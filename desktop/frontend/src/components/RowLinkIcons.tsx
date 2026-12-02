import type { AboutLink } from "../aboutLinks";
import { LinkIcon } from "./LinkIcon";

// How many of a row's links show as icons before the rest fold into "+N".
export function shownLinks(links: AboutLink[], named: boolean): AboutLink[] {
  return links.slice(0, named ? 2 : 3);
}

// A project's About links as its row draws them, without the clicks: for the
// Row builder's copy of a row.
export function RowLinkIcons({ links, named }: { links: AboutLink[]; named: boolean }) {
  const shown = shownLinks(links, named);
  const more = links.length - shown.length;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {shown.map((link) => (
        <span key={link.url} className="inline-flex min-w-0 items-center gap-1" title={link.what}>
          <LinkIcon link={link} />
          {named && <span className="max-w-[7rem] truncate">{link.name}</span>}
        </span>
      ))}
      {more > 0 && <span className="tabular-nums text-[var(--text-muted)]">+{more}</span>}
    </span>
  );
}
