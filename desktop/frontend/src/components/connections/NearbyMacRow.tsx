import type { NearbyMac } from "../../peer/nearbyMacs";
import { Row } from "./GroupedList";
import { DeviceStatus } from "./DeviceStatus";
import { LaptopIcon } from "./LaptopIcon";
import { NearbyAction } from "./NearbyAction";
import { NearbyStatus } from "./NearbyStatus";

// A Mac lpm found on this network. Connecting asks it for approval, so the row
// stays put while that's outstanding, and says there how it ended.
export function NearbyMacRow({
  mac,
  hostEnabled,
  askingName,
  onConnect,
  onCancel,
}: {
  mac: NearbyMac;
  hostEnabled: boolean;
  askingName: string;
  onConnect: () => void;
  onCancel: () => void;
}) {
  const idle = mac.opensThis ? (
    <DeviceStatus hostEnabled={hostEnabled} connected={false} nearby />
  ) : (
    <p className="text-[11px] text-[var(--text-muted)]">Nearby on this network</p>
  );
  return (
    <Row>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-active)] text-[var(--text-muted)]">
        <LaptopIcon size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{mac.name}</p>
        <NearbyStatus mac={mac} name={mac.name} idle={idle} />
      </div>
      <NearbyAction mac={mac} name={mac.name} askingName={askingName} onConnect={onConnect} onCancel={onCancel} />
    </Row>
  );
}
