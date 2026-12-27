import { Undo2 } from "lucide-react";
import { listPhrase } from "../../cronDescribe";
import { BTN_SECONDARY_SM } from "../ui/buttons";

interface ConfigRemovedRowProps {
  label: string;
  // The profiles it went from as well.
  profiles: string[];
  onUndo: () => void;
}

export function ConfigRemovedRow({ label, profiles, onUndo }: ConfigRemovedRowProps) {
  const name = label || "untitled";
  return (
    <div className="flex min-h-9 items-center gap-3 py-1 pl-[30px] pr-2 text-[12px] text-[var(--text-muted)]">
      <span role="status" className="min-w-0 flex-1 break-words">
        <s className="mr-2 font-medium">{name}</s>
        removed
        {profiles.length > 0 && `, also from the ${profiles.length === 1 ? "profile" : "profiles"} ${listPhrase(profiles)}`}
      </span>
      <button
        type="button"
        onClick={onUndo}
        aria-label={`Undo removing ${name}`}
        className={`${BTN_SECONDARY_SM} flex shrink-0 items-center gap-1.5`}
      >
        <Undo2 size={12} strokeWidth={2} aria-hidden />
        Undo
      </button>
    </div>
  );
}
