import { useRef } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import type { AboutLink } from "../aboutLinks";
import { useHoverPopup } from "../hooks/useHoverPopup";
import { openAboutEditor } from "../store/aboutEditor";
import { LinkIcon } from "./LinkIcon";
import { shownLinks } from "./RowLinkIcons";
import { SidebarAboutCard } from "./SidebarAboutCard";

const OPEN_AFTER_MS = 450;

interface SidebarRowLinksProps {
  project: string;
  label: string;
  about: string;
  links: AboutLink[];
  named: boolean;
}

// A project's About links on its sidebar row: each site's icon opens its link,
// "+N" or a rest on them shows the About with every link.
export function SidebarRowLinks({ project, label, about, links, named }: SidebarRowLinksProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const popup = useHoverPopup(ref, OPEN_AFTER_MS);
  const shown = shownLinks(links, named);
  const more = links.length - shown.length;
  const quiet = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <>
      <span
        ref={ref}
        {...popup.trigger}
        onDoubleClick={quiet}
        className="inline-flex shrink-0 items-center gap-0.5"
      >
        {shown.map((link) => (
          <button
            key={link.url}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              popup.hide();
              BrowserOpenURL(link.url);
            }}
            onPointerDown={quiet}
            aria-label={`Open ${link.what}`}
            className="inline-flex min-w-0 items-center gap-1 rounded px-0.5 py-px text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <LinkIcon link={link} />
            {named && <span className="max-w-[7rem] truncate">{link.name}</span>}
          </button>
        ))}
        {more > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              popup.show();
            }}
            onPointerDown={quiet}
            aria-label={`${links.length} links in ${label}`}
            aria-haspopup="dialog"
            aria-expanded={popup.open}
            className="rounded px-0.5 tabular-nums text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            +{more}
          </button>
        )}
      </span>
      {popup.open && (
        <SidebarAboutCard
          anchorRef={ref}
          projectLabel={label}
          about={about}
          links={links}
          onEdit={() => openAboutEditor(project)}
          onPointerEnter={popup.panel.onPointerEnter}
          onPointerLeave={popup.panel.onPointerLeave}
          onClose={popup.hide}
        />
      )}
    </>
  );
}
