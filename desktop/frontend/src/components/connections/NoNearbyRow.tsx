import { useEffect } from "react";
import { MACHINE as M } from "../../machineWords";
import { Row } from "./GroupedList";
import { LaptopIcon } from "./LaptopIcon";

// Stands in for the computers found on this network while there are none, since
// one only shows up once its own Allow control is on.
export function NoNearbyRow({
  searchFailed,
  offline,
  refresh,
}: {
  searchFailed: boolean;
  offline: boolean;
  refresh: () => Promise<void>;
}) {
  // Whether this computer is on a network is only read again when something asks.
  useEffect(() => {
    const check = () => void refresh();
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, [refresh]);

  const title = searchFailed ? `Can't look for ${M.plural} on this network` : `No ${M.plural} found yet`;
  const text = searchFailed
    ? `Use an invite instead: paste one from ${M.otherMachine}, or create one here.`
    : offline
      ? `${M.ThisMachine} doesn't seem to be on a network. Join the one ${M.otherMachine} is on, and turn on Allow control there.`
      : `On ${M.otherMachine}, open lpm and turn on Allow control. It shows here by itself, ready to connect without an invite.`;

  return (
    <Row>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-active)] text-[var(--text-muted)]">
        <LaptopIcon size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{text}</p>
      </div>
    </Row>
  );
}
