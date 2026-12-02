import type { RefObject } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { hasWords as saysMore, type AboutLink } from "../aboutLinks";
import { AboutText } from "./AboutText";
import { LinkIcon } from "./LinkIcon";
import { SidebarRowCard } from "./SidebarRowCard";

interface SidebarAboutCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  projectLabel: string;
  about: string;
  links: AboutLink[];
  onEdit: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
}

// The card beside a row's link icons: the project's About and every link in it.
export function SidebarAboutCard({ anchorRef, projectLabel, about, links, onEdit, onPointerEnter, onPointerLeave, onClose }: SidebarAboutCardProps) {
  const hasWords = saysMore(about);
  return (
    <SidebarRowCard
      anchorRef={anchorRef}
      besideItsRow
      measureKey={about}
      ariaLabel={`About ${projectLabel}`}
      projectLabel={projectLabel}
      action={{ label: "Edit About…", run: onEdit }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onClose={onClose}
    >
      {hasWords && (
        <AboutText
          text={about}
          className="max-h-40 overflow-y-auto px-3 pb-2 text-[12px] leading-snug text-[var(--text-secondary)]"
        />
      )}
      <div className={hasWords ? "border-t border-[var(--border)] pt-1" : ""}>
        {links.map((link) => (
          <button
            key={link.url}
            type="button"
            onClick={() => {
              onClose();
              BrowserOpenURL(link.url);
            }}
            title={link.url}
            className="flex h-7 w-full items-center gap-2 px-3 text-left hover:bg-[var(--bg-hover)]"
          >
            <LinkIcon link={link} size={14} />
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-primary)]">{link.name}</span>
            {link.name !== link.host && (
              <span className="max-w-[45%] shrink-0 truncate text-[11px] text-[var(--text-muted)]">{link.host}</span>
            )}
          </button>
        ))}
      </div>
    </SidebarRowCard>
  );
}
