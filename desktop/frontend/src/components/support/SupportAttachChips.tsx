import { X } from "lucide-react";
import { ATTACH_KINDS } from "../../support/attachKinds";
import type { SupportAttachment } from "../../support/supportChatStore";

// What's attached to the report, above its words, each one removable.
export function SupportAttachChips({
  attachments,
  onRemove,
}: {
  attachments: SupportAttachment[];
  onRemove: (id: string) => void;
}) {
  if (!attachments.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 px-3 pt-2.5">
      {attachments.map(({ id, kind, label }) => {
        const Icon = ATTACH_KINDS[kind].icon;
        return (
          <span
            key={id}
            className="flex h-6 max-w-[280px] items-center gap-1.5 rounded-md bg-[var(--composer-hover-bg)] pl-2 pr-0.5 text-[11.5px] text-[var(--composer-fg)]"
          >
            <Icon size={12} className="shrink-0 text-[var(--composer-fg-muted)]" aria-hidden="true" />
            <span className="truncate">{label}</span>
            <button
              type="button"
              aria-label={`Remove ${label}`}
              onClick={() => onRemove(id)}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--composer-fg-muted)] hover:text-[var(--composer-fg)]"
            >
              <X size={11} aria-hidden="true" />
            </button>
          </span>
        );
      })}
    </div>
  );
}
