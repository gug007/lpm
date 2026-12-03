import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { HAIRLINE, HAIRLINE_DIVIDE, SURFACE } from "./conversationScope";

const CARD = `overflow-hidden rounded-xl ${SURFACE}`;

// Entries delivered together, on one card: a heading that counts them, then a
// line each. Named by `label`, it's a section of its own.
export function ConversationGroupCard({
  icon: Icon,
  title,
  aside,
  label,
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  aside?: ReactNode;
  label?: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <div className="flex h-9 items-center gap-2 px-3 text-[13px]">
        <Icon size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="font-semibold text-[var(--text-primary)]">{title}</span>
        {aside}
      </div>
      <div className={`divide-y border-t ${HAIRLINE} ${HAIRLINE_DIVIDE}`}>{children}</div>
    </>
  );
  return label ? (
    <section aria-label={label} className={CARD}>
      {body}
    </section>
  ) : (
    <div className={CARD}>{body}</div>
  );
}
