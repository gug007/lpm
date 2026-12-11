import { Calendar } from "lucide-react";

// The day a to-do waits for, where its age would be.
export function TodoDayMark({ label, title }: { label: string; title: string }) {
  return (
    <span title={title} className="inline-flex items-center gap-1 align-top text-[var(--text-secondary)]">
      <Calendar size={11} aria-hidden className="shrink-0" />
      {label}
    </span>
  );
}
