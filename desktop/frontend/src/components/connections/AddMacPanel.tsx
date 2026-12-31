import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { ManualDetailsFields } from "./ManualDetailsFields";
import { PasteInviteField } from "./PasteInviteField";

// Both ways in to another Mac, in the order people reach for them: paste the
// invite you were sent, or — when the invite couldn't make the trip — type what
// it contained.
export function AddMacPanel({
  busy,
  focusInvite,
  controlOn,
  onEdit,
  onInvite,
  onManual,
}: {
  busy: boolean;
  focusInvite: boolean;
  controlOn: boolean;
  onEdit: () => void;
  // Resolves false when the connection failed, which keeps the invite in the field.
  onInvite: (raw: string, both: boolean) => Promise<boolean> | void;
  onManual: (address: string, port: number, code: string) => Promise<boolean>;
}) {
  const [manualOpen, setManualOpen] = useState(false);

  return (
    <>
      <div className="px-4 py-3">
        <PasteInviteField
          busy={busy}
          autoFocus={focusInvite}
          controlOn={controlOn}
          onEdit={onEdit}
          onConnect={onInvite}
        />
      </div>

      <button
        type="button"
        onClick={() => setManualOpen((v) => !v)}
        aria-expanded={manualOpen}
        className="flex w-full items-center px-4 py-3 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
      >
        <span className="flex-1">Enter details manually</span>
        <ChevronRight
          size={14}
          className={`text-[var(--text-muted)] transition-transform ${manualOpen ? "rotate-90" : ""}`}
        />
      </button>

      {manualOpen && <ManualDetailsFields busy={busy} onEdit={onEdit} onConnect={onManual} />}
    </>
  );
}
