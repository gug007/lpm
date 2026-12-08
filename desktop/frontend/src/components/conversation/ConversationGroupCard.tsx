import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ConversationCardHeading } from "./ConversationCardHeading";
import { HAIRLINE, HAIRLINE_DIVIDE, SURFACE } from "./conversationScope";
import type { CardFold } from "./useListedFold";

const CARD = `overflow-hidden rounded-xl ${SURFACE}`;

// Entries delivered together, on one card: a heading that counts them, then a
// line each, unless it's folded. Named by `label`, it's a section of its own.
export function ConversationGroupCard({
  icon,
  title,
  aside,
  label,
  fold,
  children,
}: {
  icon: LucideIcon;
  title: ReactNode;
  aside?: ReactNode;
  label?: string;
  fold?: CardFold;
  children: ReactNode;
}) {
  const body = (
    <>
      <ConversationCardHeading icon={icon} title={title} aside={aside} fold={fold} />
      {(!fold || fold.open) && <div className={`divide-y border-t ${HAIRLINE} ${HAIRLINE_DIVIDE}`}>{children}</div>}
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
