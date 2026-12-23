import { Wrench } from "lucide-react";
import { CancelCiFixLoop } from "../../bridge/commands";
import type { CiFixLoop } from "../types";
import { BTN_SECONDARY_SM } from "./ui/buttons";

/** In the dialog that created a pull request: an agent is set to fix its
 *  failing checks, with a way to call it off. */
export function PrCreatedFixLoop({ loop }: { loop: CiFixLoop }) {
  return (
    <div role="status" className="flex items-center gap-2 text-[12px] leading-snug text-[var(--text-secondary)]">
      <Wrench size={12} className="shrink-0" style={{ color: "var(--accent-indigo)" }} />
      <span className="min-w-0 flex-1">
        {loop.agent} fixes a check that fails, up to {loop.maxRounds} rounds.
      </span>
      <button
        type="button"
        onClick={() => void CancelCiFixLoop(loop.project).catch(() => {})}
        className={BTN_SECONDARY_SM}
      >
        Don't fix
      </button>
    </div>
  );
}
