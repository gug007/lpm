import type { ReactNode } from "react";

interface JobBannerProps {
  icon: ReactNode;
  // What the page has to say, in a few words, then the rest of it.
  title: string;
  children: ReactNode;
  actions: ReactNode;
  className?: string;
}

// A line across the top of an automation's page about the state it's in, next
// to what changes it.
export function JobBanner({ icon, title, children, actions, className = "" }: JobBannerProps) {
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-[var(--bg-secondary)] px-3 py-2.5 text-[13px] leading-snug text-[var(--text-secondary)] ${className}`}
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--bg-active)]">{icon}</span>
      <p className="min-w-0 flex-[1_1_240px] [overflow-wrap:anywhere]">
        <span className="font-semibold text-[var(--text-primary)]">{title}</span> {children}
      </p>
      <span className="flex shrink-0 items-center gap-2">{actions}</span>
    </div>
  );
}
