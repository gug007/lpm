import { useNow } from "../../hooks/useNow";
import { deviceStatus, type DeviceSeen } from "../../peer/deviceStatus";
import { StatusLine } from "./StatusLine";

// What a computer that opens this one says about itself: with the green dot
// while it is connected here, and when it last was while it isn't.
export function DeviceStatus({
  hostEnabled,
  connected,
  nearby,
  seen,
}: {
  hostEnabled: boolean;
  connected: boolean;
  nearby: boolean;
  seen?: DeviceSeen;
}) {
  const now = useNow(!connected && !!seen?.lastSeen, 60_000);
  const text = deviceStatus({ hostEnabled, connected, nearby, seen, now });
  return connected ? (
    <StatusLine tone="live" text={text} />
  ) : (
    <p className="text-[11px] text-[var(--text-muted)]">{text}</p>
  );
}
