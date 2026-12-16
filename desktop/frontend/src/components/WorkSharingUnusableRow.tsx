import { useState } from "react";
import { isLinuxHost } from "../peer/platform";
import { unusableStatus, unblock, type SharingComputer } from "../workSharing";
import { MachineIcon } from "./MachineIcon";
import { BTN_SECONDARY_SM } from "./ui/buttons";

// A computer that can't take the project's work now: why, and the button that
// changes it when something here can.
export function WorkSharingUnusableRow({
  computer,
  onUse,
}: {
  computer: SharingComputer;
  onUse: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const button = unblock(computer);
  const waking = computer.wake === "waking";
  const fix = computer.state === "needsUpdate" ? `Update lpm on ${computer.name}` : undefined;
  return (
    <div title={fix} className="flex min-h-9 items-center gap-2.5 px-3.5 py-1 text-[var(--text-muted)]">
      <MachineIcon server={isLinuxHost(computer)} />
      <span className="min-w-0 truncate text-[13px] text-[var(--text-secondary)]">{computer.name}</span>
      <span className="ml-auto shrink-0 pl-2 text-right text-[11px] leading-[15px]">{unusableStatus(computer)}</span>
      {button && !waking && (
        <button
          type="button"
          title={button.title}
          aria-label={`${button.label}: ${computer.name}`}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onUse().finally(() => setBusy(false));
          }}
          className={`${BTN_SECONDARY_SM} shrink-0`}
        >
          {button.label}
        </button>
      )}
    </div>
  );
}
