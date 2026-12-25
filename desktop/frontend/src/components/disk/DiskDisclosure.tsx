import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

/** A line that unfolds into a list. */
export function DiskDisclosure({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const listId = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={onToggle}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl py-2 pl-4 pr-5 text-left text-[13px] text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      >
        {title}
        <ChevronRight
          size={15}
          className={`shrink-0 text-[var(--text-muted)] transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && (
        <ul id={listId} className="flex flex-col gap-2 px-4 pb-3.5 text-[12px]">
          {children}
        </ul>
      )}
    </div>
  );
}
