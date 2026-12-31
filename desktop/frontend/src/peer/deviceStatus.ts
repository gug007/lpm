import { MACHINE as M } from "../machineWords";
import { ago, pairedDate } from "../mobile/phoneStatus";

export interface DeviceSeen {
  createdAt?: number;
  lastSeen?: number | null;
}

// "Last connected 3 weeks ago", in the words the phones use. Empty for one paired
// before lpm kept the time.
export function lastConnected({ createdAt, lastSeen }: DeviceSeen, now: number): string {
  if (lastSeen) return `Last connected ${ago(lastSeen, now)}`;
  if (lastSeen !== 0) return "";
  return createdAt ? `Not seen since pairing on ${pairedDate(createdAt, now)}` : "Not seen since pairing";
}

// What the row of a computer that opens this one says: whether it is connected or
// when it last was, whether Allow control keeps it out, and whether connecting
// back is one click away.
export function deviceStatus({
  hostEnabled,
  connected = false,
  nearby,
  seen = {},
  now = Date.now(),
}: {
  hostEnabled: boolean;
  connected?: boolean;
  nearby: boolean;
  seen?: DeviceSeen;
  now?: number;
}): string {
  if (connected) return withNearby(`Connected now · can open ${M.thisMachine}'s projects`, nearby);
  const last = lastConnected(seen, now);
  const off = `an open ${M.thisMachine} once Allow control is on`;
  if (!hostEnabled) return withNearby(last ? `${last} · c${off}` : `C${off}`, nearby);
  if (last) return withNearby(last, nearby);
  return nearby
    ? withNearby(`Can open ${M.thisMachine}'s projects`, true)
    : `Can open ${M.thisMachine}'s projects from over there`;
}

const withNearby = (text: string, nearby: boolean) => (nearby ? `${text} · nearby on this network` : text);
