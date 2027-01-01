import { useRef, useState } from "react";
import { Cookie, Copy, SlidersHorizontal } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { serverName } from "../../localServer";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { clearNote } from "./siteData";

interface SiteButtonProps {
  projectName: string;
  /** The address of the page on show. */
  url: string;
  onClear: () => void;
}

/** At the start of the address: what can be done with the site on show. */
export function SiteButton({ projectName, url, onClear }: SiteButtonProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const note = clearNote(url);

  const act = (run: () => void) => () => {
    setOpen(false);
    run();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="This site"
        title="This site"
        className={`absolute left-1 top-[3px] flex h-[22px] w-6 items-center justify-center rounded-[5px] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] ${
          open ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
        }`}
      >
        <SlidersHorizontal size={12} />
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} onClose={() => setOpen(false)}>
          <div className="w-[290px]">
            <p className="truncate px-3 pb-1 pt-0.5 text-[11px] text-[var(--text-muted)]">{serverName(projectName, url)}</p>
            <ContextMenuItem
              label="Copy the address"
              icon={<Copy size={13} />}
              onClick={act(() => void copyToClipboard(url))}
            />
            <ContextMenuItem
              label="Clear this site's data"
              description={note.text}
              icon={<Cookie size={13} />}
              disabled={!note.can}
              onClick={act(onClear)}
            />
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
