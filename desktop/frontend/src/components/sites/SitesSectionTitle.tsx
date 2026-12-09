import type { ReactNode } from "react";

// A section heading on the Browser & sign-ins page, with a line under it.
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
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        {caption && (
          <p className="text-[12px] leading-snug text-[var(--text-muted)]">
            {caption}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
