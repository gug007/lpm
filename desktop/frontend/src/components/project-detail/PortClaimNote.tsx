import { TriangleAlert } from "lucide-react";
import { BTN_ON_NOTE } from "../ui/buttons";
import type { TakenPort } from "./usePortClaim";

// Under a port another service already has: whose it is, and the next one
// nobody has. The port can still be saved as typed.
export function PortClaimNote({
  port,
  claim,
  projectLabel,
  next,
  onUsePort,
}: TakenPort & { port: number; onUsePort: (port: number) => void }) {
  return (
    <div role="status" className="mt-1.5 flex items-start gap-2 text-[11.5px] leading-[18px] text-[var(--accent-amber-text)]">
      <TriangleAlert size={12} aria-hidden className="mt-[3px] shrink-0" />
      <p className="min-w-0 flex-1 break-words">
        <strong className="font-semibold">{claim.service}</strong>
        {projectLabel && (
          <>
            {" in "}
            <strong className="font-semibold">{projectLabel}</strong>
          </>
        )}{" "}
        already uses port {port}, so they can't run together.
      </p>
      {next > 0 && (
        <button type="button" onClick={() => onUsePort(next)} className={BTN_ON_NOTE}>
          Use {next}
        </button>
      )}
    </div>
  );
}
