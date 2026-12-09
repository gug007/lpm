import type { ReactNode } from "react";

// A section heading on the Browser & sign-ins page: the title and its actions
// on one line, the caption under them.
export function SitesSectionTitle({
  title,
  caption,
  actions,
}: {
  title: string;
  caption?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="min-w-0 flex-[1_1_14rem] text-[14px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {actions && (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </div>
      {caption && (
        <p className="max-w-[68ch] text-[12px] leading-snug text-[var(--text-muted)]">
          {caption}
        </p>
      )}
    </div>
  );
}
