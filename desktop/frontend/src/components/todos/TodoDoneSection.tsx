import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { TODO_SECTION } from "./todoStyles";

interface TodoDoneSectionProps {
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

// Finished to-dos, folded away until asked for.
export function TodoDoneSection({ label, count, open, onToggle, children }: TodoDoneSectionProps) {
  return (
    <section aria-label={label}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`${TODO_SECTION} w-full text-left text-[var(--text-muted)] hover:text-[var(--text-secondary)]`}
      >
        <ChevronRight size={12} className={`self-center transition-transform ${open ? "rotate-90" : ""}`} />
        {label}
        <span className="font-normal">{count}</span>
      </button>
      {open && children}
    </section>
  );
}
