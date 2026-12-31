import type { DiscoveredPeer, PeerHostDevice } from "./usePeerState";

// A request to pair that a nearby machine hasn't answered yet. `sas` is the
// number to compare on both, once it has asked over there.
export interface PairRequestOut {
  mac: DiscoveredPeer;
  sas: string;
}

export interface FailedPairRequest {
  mac: DiscoveredPeer;
  // As it came; the row puts it in words with the name it shows.
  error: string;
}

export interface NearbyMac extends DiscoveredPeer {
  // Still on the network. One that left keeps its row while a request to it is
  // out, or while the row says how the last one ended.
  seen: boolean;
  waiting: boolean;
  sas: string;
  error: string;
  // It can open this computer already, so connecting adds the other direction.
  opensThis: boolean;
  // This computer opened it until it stopped accepting it, so its row is there
  // already and connecting brings that one back.
  again: boolean;
}

export function nearbyMacs({
  found,
  pairedIds,
  refused = new Map(),
  devices,
  request,
  failures,
}: {
  found: DiscoveredPeer[];
  // The ones this computer opens now.
  pairedIds: Set<string>;
  // The ones that no longer accept it, by the name they have here.
  refused?: Map<string, string>;
  devices: PeerHostDevice[];
  request: PairRequestOut | null;
  failures: FailedPairRequest[];
}): NearbyMac[] {
  const seen = new Set(found.map((m) => m.id));
  const asked = [...failures.map((f) => f.mac), ...(request ? [request.mac] : [])];
  const byId = new Map([...asked, ...found].map((m) => [m.id, m]));
  return [...byId.values()]
    .filter((m) => !pairedIds.has(m.id))
    .map((m) => {
      const waiting = request?.mac.id === m.id;
      const device = devices.find((d) => d.hostId === m.id);
      return {
        id: m.id,
        name: refused.get(m.id) || device?.name || m.name,
        hosts: m.hosts,
        port: m.port,
        dev: m.dev,
        seen: seen.has(m.id),
        waiting,
        sas: waiting ? request.sas : "",
        error: waiting ? "" : (failures.find((f) => f.mac.id === m.id)?.error ?? ""),
        opensThis: !!device,
        again: refused.has(m.id),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
