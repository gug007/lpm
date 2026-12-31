import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PeerDiscoveryStart,
  PeerDiscoveryStop,
  PeerPairCancel,
  PeerPairRequest,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { peerFix, peerStatus } from "./peerStatus";
import { nearbyMacs, type FailedPairRequest, type PairRequestOut } from "./nearbyMacs";
import type { DiscoveredPeer, PeerClient, PeerHostDevice } from "./usePeerState";

const REPLACED = "pairing cancelled";

const without = (failures: FailedPairRequest[], id: string) => failures.filter((f) => f.mac.id !== id);

// The machines lpm finds on this network, and asking one to let this computer
// in. Each keeps its own answer: a request is matched to its machine from the
// call that made it, so an answer can't land on another row.
export function useNearbyMacs({
  peers,
  devices,
  refresh,
  cancelOnUnmount,
}: {
  peers: PeerClient[];
  devices: PeerHostDevice[];
  refresh: () => Promise<void>;
  cancelOnUnmount: boolean;
}) {
  const [found, setFound] = useState<DiscoveredPeer[]>([]);
  const [searchFailed, setSearchFailed] = useState(false);
  const [search, setSearch] = useState(0);
  const [request, setRequest] = useState<PairRequestOut | null>(null);
  const [failures, setFailures] = useState<FailedPairRequest[]>([]);
  const asked = useRef<DiscoveredPeer | null>(null);
  const turn = useRef(0);

  useEffect(() => {
    let heard = false;
    let left = false;
    const show = (list: DiscoveredPeer[]) => setFound(Array.isArray(list) ? list : []);
    const off = EventsOn("peer-discovery", (list: DiscoveredPeer[]) => {
      heard = true;
      show(list);
    });
    // Another screen may be looking already, and only changes are announced.
    PeerDiscoveryStart()
      .then((list: DiscoveredPeer[]) => {
        if (left) return;
        setSearchFailed(false);
        if (!heard) show(list);
      })
      .catch(() => {
        if (!left) setSearchFailed(true);
      });
    return () => {
      left = true;
      if (typeof off === "function") off();
      void PeerDiscoveryStop();
    };
  }, [search]);

  const searchAgain = useCallback(() => setSearch((n) => n + 1), []);

  useEffect(
    () =>
      EventsOn("peer-pair-pending", (p: { sas?: string; host?: string }) => {
        const mac = asked.current;
        if (!mac || (p?.host && !mac.hosts.includes(p.host))) return;
        setRequest({ mac, sas: p?.sas ?? "" });
      }),
    [],
  );

  const [pairedIds, refused] = useMemo(() => {
    const paired = new Set<string>();
    const out = new Map<string, string>();
    for (const p of peers) {
      if (!p.hostId) continue;
      if (peerFix(peerStatus(p)) === "pairAgain") out.set(p.hostId, p.alias || p.host);
      else paired.add(p.hostId);
    }
    return [paired, out];
  }, [peers]);

  // One that paired some other way has nothing left to say about an old request,
  // now or if it is disconnected later.
  useEffect(() => {
    setFailures((cur) => (cur.some((f) => pairedIds.has(f.mac.id)) ? cur.filter((f) => !pairedIds.has(f.mac.id)) : cur));
  }, [pairedIds]);

  const wait = useCallback((mac: DiscoveredPeer | null) => {
    asked.current = mac;
    setRequest(mac && { mac, sas: "" });
  }, []);

  const connect = useCallback(
    async (mac: DiscoveredPeer): Promise<string | null> => {
      const mine = ++turn.current;
      const replaced = asked.current;
      setFailures((cur) =>
        replaced && replaced.id !== mac.id
          ? [...without(without(cur, mac.id), replaced.id), { mac: replaced, error: REPLACED }]
          : without(cur, mac.id),
      );
      wait(mac);
      try {
        const res = (await PeerPairRequest(mac.hosts, mac.port)) as { slug?: string } | null;
        await refresh();
        if (turn.current === mine) wait(null);
        return res?.slug ?? "";
      } catch (err) {
        if (turn.current !== mine) return null;
        wait(null);
        setFailures((cur) => [...without(cur, mac.id), { mac, error: String(err) }]);
        return null;
      }
    },
    [refresh, wait],
  );

  const cancel = useCallback(() => {
    turn.current++;
    wait(null);
    void PeerPairCancel();
  }, [wait]);

  const clearFailures = useCallback(() => setFailures([]), []);

  // Leaving a screen that showed the code to compare leaves nobody to compare it.
  useEffect(() => {
    if (!cancelOnUnmount) return;
    return () => {
      if (asked.current) void PeerPairCancel();
    };
  }, [cancelOnUnmount]);

  const macs = useMemo(
    () => nearbyMacs({ found, pairedIds, refused, devices, request, failures }),
    [found, pairedIds, refused, devices, request, failures],
  );

  return { macs, request, searchFailed, searchAgain, connect, cancel, clearFailures };
}
