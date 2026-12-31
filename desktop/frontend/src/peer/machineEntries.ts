import type { NearbyMac } from "./nearbyMacs";
import type { PeerClient, PeerHostDevice } from "./usePeerState";

// One machine in the list: the peer this Mac opens, the device that opens this
// Mac, or both when the device reported the hostId the peer paired with. A device
// also found on this network carries that find, so it isn't listed again for it.
export interface MachineEntry {
  key: string;
  peer: PeerClient | null;
  device: PeerHostDevice | null;
  nearby?: NearbyMac;
}

export function machineEntries(
  peers: PeerClient[],
  devices: PeerHostDevice[],
  nearby: NearbyMac[] = [],
): MachineEntry[] {
  const byHostId = new Map(devices.filter((d) => d.hostId).map((d) => [d.hostId, d]));
  const matched = new Set<string>();
  const entries: MachineEntry[] = peers.map((peer) => {
    const found = peer.hostId ? byHostId.get(peer.hostId) : undefined;
    const device = found && !matched.has(found.id) ? found : null;
    if (device) matched.add(device.id);
    return { key: peer.slug, peer, device };
  });
  const free = new Map(nearby.map((m) => [m.id, m]));
  for (const device of devices) {
    if (matched.has(device.id)) continue;
    const found = device.hostId ? free.get(device.hostId) : undefined;
    if (found) free.delete(found.id);
    entries.push({ key: `device:${device.id}`, peer: null, device, ...(found && { nearby: found }) });
  }
  return entries;
}

// The nearby machines no entry stands for, which get rows of their own. One to
// pair with again has its row, which says so.
export function nearbyAlone(entries: MachineEntry[], nearby: NearbyMac[]): NearbyMac[] {
  const listed = new Set(entries.map((e) => e.nearby?.id));
  return nearby.filter((m) => !m.again && !listed.has(m.id));
}
