import type { HTMLAttributes } from "react";

/** A one-line bar above a project. */
export function ProjectBar(props: Omit<HTMLAttributes<HTMLDivElement>, "className">) {
  return (
    <div
      {...props}
      className="mt-1 flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px]"
    />
  );
}
