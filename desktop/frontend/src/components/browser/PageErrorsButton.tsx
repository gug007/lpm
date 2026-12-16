import { useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { PageErrorsMenu } from "./PageErrorsMenu";
import { usePageErrorCount } from "./usePageErrors";

/** The browser toolbar's count of what went wrong on the page, there only once
 *  something has. */
export function PageErrorsButton({ id, projectName }: { id: string; projectName: string }) {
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
        className="flex h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium tabular-nums text-[var(--accent-red)] transition-colors hover:bg-[var(--bg-hover)]"
      >
        <CircleAlert size={13} />
        {count}
      </button>
      {open && buttonRef.current && (
        <PageErrorsMenu id={id} projectName={projectName} anchor={buttonRef.current} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
