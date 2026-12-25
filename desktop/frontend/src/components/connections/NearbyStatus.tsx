import type { ReactNode } from "react";
import { MACHINE as M } from "../../machineWords";
import type { NearbyMac } from "../../peer/nearbyMacs";
import { pairingError } from "../../peer/pairingError";
import { groupSas } from "./groupSas";

// What a computer found on this network is doing about connecting: `idle` until
// it is asked, then the number to compare, then why it didn't pair.
export function NearbyStatus({ mac, name, idle }: { mac: NearbyMac; name: string; idle: ReactNode }) {
  return (
    <div aria-live="polite">
      {mac.waiting ? (
        <>
          <p className="truncate text-[11px] text-[var(--text-muted)]">Waiting for approval on {name}</p>
          {mac.sas && (
            <p className="mt-1 font-mono text-base font-semibold tracking-[0.2em] text-[var(--text-primary)] tabular-nums">
              {groupSas(mac.sas)}
            </p>
          )}
        </>
      ) : mac.error ? (
        <p className="text-[11px] leading-relaxed text-[var(--accent-red-text)] [overflow-wrap:anywhere]">
          {pairingError(mac.error, name)}
          {!mac.seen && ` ${M.ThisMachine} no longer sees it on this network.`}
        </p>
      ) : (
        idle
      )}
    </div>
  );
}
