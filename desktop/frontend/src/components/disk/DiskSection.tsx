import { useId, type ReactNode } from "react";

export function DiskSection({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <div className="px-0.5">
        <h2 id={id} className="text-[14px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {text && <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{text}</p>}
      </div>
      {children}
    </section>
  );
}
