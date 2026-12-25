import { MACHINE as M } from "../machineWords";

// What the row of a computer that opens this one says: whether it can right now,
// and whether connecting back is one click away.
export function deviceStatus({
  hostEnabled,
  connected = false,
  nearby,
}: {
  hostEnabled: boolean;
  connected?: boolean;
  nearby: boolean;
}): string {
  const base = connected
    ? `Connected now · can open ${M.thisMachine}'s projects`
    : hostEnabled
      ? `Can open ${M.thisMachine}'s projects`
      : `Can open ${M.thisMachine} once Allow control is on`;
  if (nearby) return `${base} · nearby on this network`;
  return hostEnabled && !connected ? `${base} from over there` : base;
}
