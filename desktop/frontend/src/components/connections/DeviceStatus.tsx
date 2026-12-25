import { deviceStatus } from "../../peer/deviceStatus";
import { StatusLine } from "./StatusLine";

// What a computer that opens this one says about itself: with the green dot
// while it is connected here, and in plain words while it isn't.
export function DeviceStatus(props: { hostEnabled: boolean; connected: boolean; nearby: boolean }) {
  const text = deviceStatus(props);
  return props.connected ? (
    <StatusLine tone="live" text={text} />
  ) : (
    <p className="text-[11px] text-[var(--text-muted)]">{text}</p>
  );
}
