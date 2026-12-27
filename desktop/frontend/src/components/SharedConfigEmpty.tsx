import { Copy, Users } from "lucide-react";
import { BTN_PRIMARY, BTN_SECONDARY } from "./ui/buttons";
import { EmptyState } from "./ui/EmptyState";

interface SharedConfigEmptyProps {
  // Null when the project has nothing of its own to copy.
  onCopy: (() => void) | null;
  onStartEmpty: () => void;
}

// In place of the editor while the project has no .lpm.yml.
export function SharedConfigEmpty({ onCopy, onStartEmpty }: SharedConfigEmptyProps) {
  return (
    <EmptyState
      icon={<Users size={20} strokeWidth={1.7} aria-hidden />}
      title="Nothing is shared yet"
      body="Put services, actions and profiles here and everyone who opens this project in lpm gets them. Saving creates .lpm.yml in the project folder."
    >
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => onCopy?.()}
          disabled={!onCopy}
          className={`${BTN_PRIMARY} inline-flex items-center gap-1.5`}
        >
          <Copy size={13} strokeWidth={1.9} aria-hidden />
          Copy my setup
        </button>
        <button type="button" onClick={onStartEmpty} className={BTN_SECONDARY}>
          Start empty
        </button>
      </div>
      <p className="mt-3 text-[11px] text-[var(--text-muted)]">
        {onCopy
          ? "You review it first. Variables with values are left out."
          : "You have no services, actions or profiles of your own here to copy."}
      </p>
    </EmptyState>
  );
}
