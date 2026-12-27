import { X } from "lucide-react";
import { listPhrase } from "../cronDescribe";
import type { LeftOut } from "../sharedSetup";

interface SharedLeftOutNoteProps {
  leftOut: LeftOut[];
  onDismiss: () => void;
}

// Over the shared file after someone's own setup was copied into it: which
// variables stayed behind, never what they hold.
export function SharedLeftOutNote({ leftOut, onDismiss }: SharedLeftOutNoteProps) {
  const count = leftOut.reduce((n, { names }) => n + names.length, 0);
  if (count === 0) return null;
  return (
    <div
      role="status"
      className="mb-3 flex items-start gap-3 rounded-lg border border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/10 px-3 py-2 text-[12px] leading-snug text-[var(--accent-amber-text)]"
    >
      <span className="min-w-0 flex-1 break-words">
        {count === 1 ? "1 variable was" : `${count} variables were`} left out, as anyone with the code could read{" "}
        {count === 1 ? "its value" : "their values"}:{" "}
        {leftOut.map(({ owner, names }, i) => (
          <span key={owner + i}>
            {i > 0 && "; "}
            {listPhrase(names)} of <b className="font-semibold">{owner}</b>
          </span>
        ))}
        .
      </span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded p-0.5 transition-opacity hover:opacity-70">
        <X size={13} strokeWidth={2} />
      </button>
    </div>
  );
}
