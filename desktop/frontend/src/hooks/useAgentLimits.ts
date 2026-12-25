import { useCallback, useEffect, useRef, useState } from "react";
import { AgentLimits, PeerInvoke } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";

export interface LimitWindow {
  usedPercent: number;
  resetsAt: number; // unix seconds; 0 when unknown
}

export interface ProviderLimits {
  provider: "claude" | "codex" | string;
  accountId?: string;
  label?: string;
  fiveHour?: LimitWindow;
  weekly?: LimitWindow;
  updatedAt: number; // unix millis
  noLimits?: boolean; // a Claude login whose replies carry no plan windows
  noFiveHour?: boolean; // a plan with a weekly window and no 5-hour one
}

export type AgentLimitsMap = Record<string, ProviderLimits>;

export interface AgentLimitsState {
  limits: AgentLimitsMap;
  loading: boolean;
  error: string;
  /** Reads the snapshot again and returns it, or undefined when it failed or
   *  a newer one arrived meanwhile. */
  refresh: () => Promise<AgentLimitsMap | undefined>;
}

const CHANGED_EVENT = "agent-limits-changed";

// A machine's snapshot: this Mac's, or the paired machine `host`'s.
function readLimits(host: string | null): Promise<unknown> {
  return host ? PeerInvoke(host, "agent_limits", {}) : AgentLimits();
}

// Its changes. A paired machine's arrive on its own stream only, so they never
// stand in for this Mac's readings.
export function onLimitsChanged(host: string | null, callback: (m: unknown) => void): () => void {
  if (!host) return EventsOn(CHANGED_EVENT, callback);
  return EventsOn(`peer-evt-${host}`, (event: { name?: string; payload?: unknown } | null) => {
    if (event?.name === CHANGED_EVENT) callback(event.payload);
  });
}

const NO_LIMITS: AgentLimitsMap = {};

// Each machine's snapshot, for as long as some view on it keeps it current.
const watched = new Map<string, { views: number; limits?: AgentLimitsMap }>();

function watch(key: string): () => void {
  const entry = watched.get(key) ?? { views: 0 };
  entry.views += 1;
  watched.set(key, entry);
  return () => {
    entry.views -= 1;
    if (entry.views === 0) watched.delete(key);
  };
}

/** A machine's readings if a view already on screen follows them, for one that
 *  has to be complete from its first paint. */
export function currentLimits(host: string | null): AgentLimitsMap | undefined {
  return watched.get(host ?? "")?.limits;
}

// Files machine `key`'s snapshot among the others.
function filed(key: string, m: unknown) {
  const entry = watched.get(key);
  if (entry) entry.limits = (m ?? {}) as AgentLimitsMap;
  return (prev: Record<string, AgentLimitsMap>) => ({ ...prev, [key]: (m ?? {}) as AgentLimitsMap });
}

// Initial fetch of the current snapshot, kept live by the backend's
// `agent-limits-changed` event (Codex file watcher + Claude statusline forwarder).
// A paired machine's (`host`) are its own accounts' readings.
export function useAgentLimits(host: string | null = null): AgentLimitsState {
  // Each machine's last snapshot ("" is this Mac's), so a view that moves between
  // machines shows the bars it had instead of none while it reads them again.
  const [snapshots, setSnapshots] = useState<Record<string, AgentLimitsMap>>({});
  const key = host ?? "";
  const limits = snapshots[key] ?? NO_LIMITS;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const alive = useRef(true);
  // A push event carries a newer snapshot than any in-flight fetch, so bumping
  // the token retires that fetch instead of letting its older reading land last.
  const token = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const mine = ++token.current;
    const current = () => alive.current && mine === token.current;
    setLoading(true);
    setError("");
    try {
      const m = await readLimits(host);
      if (!current()) return undefined;
      setSnapshots(filed(key, m));
      return (m ?? {}) as AgentLimitsMap;
    } catch (err) {
      if (current()) setError(String(err));
      return undefined;
    } finally {
      if (current()) setLoading(false);
    }
  }, [host, key]);

  useEffect(() => {
    const unwatch = watch(key);
    void refresh();
    const off = onLimitsChanged(host, (m) => {
      token.current += 1;
      setSnapshots(filed(key, m));
      setLoading(false);
      setError("");
    });
    return () => {
      if (typeof off === "function") off();
      unwatch();
    };
  }, [host, key, refresh]);

  return { limits, loading, error, refresh };
}

// Each Claude account reports its own snapshot; this is the one heard from last.
export function newestClaudeLimits(map: AgentLimitsMap): ProviderLimits | undefined {
  let best: ProviderLimits | undefined;
  for (const v of Object.values(map)) {
    if (v.provider !== "claude") continue;
    if (!best || v.updatedAt > best.updatedAt) best = v;
  }
  return best;
}
