import { useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import type { MiniApp } from "./pageErrors";
import { PageErrorsMenu } from "./PageErrorsMenu";
import { usePageErrorCount } from "./usePageErrors";

interface PageErrorsButtonProps {
  id: string;
  projectName: string;
  /** The mini app the page is, rather than one open in the browser. */
  app?: MiniApp;
}

/** The count of what went wrong on a browser tab's or a mini app's page, in the
 *  bar above it, there only once something has. */
export function PageErrorsButton({ id, projectName, app }: PageErrorsButtonProps) {
  const count = usePageErrorCount(id);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (count === 0) setOpen(false);
  }, [count]);
  if (count === 0) return null;
  const label = count === 1 ? "1 error on this page" : `${count} errors on this page`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={`flex ${app ? "h-[22px]" : "h-7"} shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium tabular-nums text-[var(--accent-red)] transition-colors hover:bg-[var(--bg-hover)] ${open ? "bg-[var(--bg-hover)]" : ""}`}
      >
        <CircleAlert size={13} />
        {count}
      </button>
      {open && buttonRef.current && (
        <PageErrorsMenu
          id={id}
          projectName={projectName}
          app={app}
          anchor={buttonRef.current}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
