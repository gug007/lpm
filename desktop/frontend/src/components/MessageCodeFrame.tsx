import type { ReactNode, Ref } from "react";

// The box around a code block or a diagram.
export function MessageCodeFrame({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div
      ref={ref}
      className="my-2 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-code,var(--bg-hover))]"
    >
      {children}
    </div>
  );
}
