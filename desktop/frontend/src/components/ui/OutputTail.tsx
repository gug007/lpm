import { useLayoutEffect, useRef } from "react";

// A command's last lines in a box of their own, opened at the end: its verdict
// is the last thing it said.
export function OutputTail({ text, label }: { text: string; label: string }) {
  const ref = useRef<HTMLPreElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);

  return (
    <pre
      ref={ref}
      role="region"
      aria-label={label}
      tabIndex={0}
      className="max-h-[104px] select-text overflow-y-auto whitespace-pre-wrap rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)] [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
    >
      {text}
    </pre>
  );
}
