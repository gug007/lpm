import { create } from "zustand";
import { PeerInvoke } from "../../bridge/commands";
import { readHostClaude, translatePool, type MachineClaudeAccounts } from "../peer/hostClaude";
import { subscribeEveryPeer, watchConnectedPeers } from "../peer/route";
import { acceptPools } from "./acceptPools";
import { announceSwitch, putOff, type ClaudePool, type PoolView, type Switched } from "./claudePool";
import { MACHINE } from "../machineWords";
import { prefixName } from "../peer/markers";
import { useAppStore } from "./app";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";

// Each connected machine's Claude accounts, read from it and kept current by the
// pool changes it forwards, so a project's menu, Settings and the sidebar's notes
// all show what that machine shows.
interface MachineClaudeStore {
  // Read from each connected machine; one too old to share them never appears.
  machines: Record<string, MachineClaudeAccounts>;
  // The connected machines' names, by slug.
  aliases: Record<string, string>;
  // The connected machines that are servers rather than desktops, by slug.
  servers: Record<string, boolean>;
  // Per machine, pool key -> the suggestion (putOff) put off here.
  dismissed: Record<string, Record<string, string>>;
  load: (slug: string) => Promise<MachineClaudeAccounts>;
  setPool: (slug: string, pool: ClaudePool | null) => void;
  accept: (slug: string, views: PoolView[], to: string) => Promise<void>;
  dismiss: (slug: string, views: PoolView[]) => void;
}

// A re-read keeps each part that didn't change, so views keyed on it don't
// take it for news and read the machine again.
function unchangedParts(prev: MachineClaudeAccounts | undefined, next: MachineClaudeAccounts): MachineClaudeAccounts {
  if (!prev) return next;
  const same = <T>(a: T, b: T) => (JSON.stringify(a) === JSON.stringify(b) ? a : b);
  return {
    ...next,
    accounts: same(prev.accounts, next.accounts),
    statuses: same(prev.statuses, next.statuses),
    usage: same(prev.usage, next.usage),
    pool: same(prev.pool, next.pool),
  };
}

export const useMachineClaudeStore = create<MachineClaudeStore>((set, get) => ({
  machines: {},
  aliases: {},
  servers: {},
  dismissed: {},

  load: async (slug) => {
    const found = await readHostClaude(slug);
    const kept = unchangedParts(get().machines[slug], found);
    set((s) => ({ machines: { ...s.machines, [slug]: kept } }));
    return kept;
  },

  setPool: (slug, pool) =>
    set((s) => {
      const machine = s.machines[slug];
      return machine ? { machines: { ...s.machines, [slug]: { ...machine, pool } } } : {};
    }),

  accept: (slug, views, to) =>
    acceptPools(
      views,
      to,
      async (key) => {
        const pool = translatePool(slug, await PeerInvoke(slug, "accept_claude_pool_pick", { key }));
        get().setPool(slug, pool);
        return pool;
      },
      { machine: get().aliases[slug] ?? MACHINE.anotherMachine, accounts: get().machines[slug]?.accounts },
    ),

  dismiss: (slug, views) => {
    const dismissed = get().dismissed;
    set({ dismissed: { ...dismissed, [slug]: { ...dismissed[slug], ...putOff(views) } } });
  },
}));

// A machine is read when it connects, and afresh when it comes back.
const offPeers = watchConnectedPeers((peers) => {
  const aliases = Object.fromEntries(peers.map((p) => [p.slug, p.alias]));
  const servers = Object.fromEntries(peers.map((p) => [p.slug, !!p.server]));
  const { machines, load } = useMachineClaudeStore.getState();
  const kept = Object.fromEntries(Object.entries(machines).filter(([slug]) => slug in aliases));
  useMachineClaudeStore.setState({ aliases, servers, machines: kept });
  for (const { slug } of peers) {
    if (!(slug in kept)) load(slug).catch(() => {});
  }
});

const offPool = subscribeEveryPeer("claude-pool-changed", (slug, raw) => {
  useMachineClaudeStore.getState().setPool(slug, translatePool(slug, raw));
});

const offSwitched = subscribeEveryPeer("claude-account-switched", (slug, raw) => {
  const s = raw as Switched;
  const { machines, aliases } = useMachineClaudeStore.getState();
  const project = s.project
    ? displayNameForProjectName(prefixName(slug, s.project), useAppStore.getState().projects)
    : "";
  const where = `${project ? ` in ${project}` : ""} on ${aliases[slug] ?? MACHINE.anotherMachine}`;
  announceSwitch(s, machines[slug]?.pool ?? null, where, machines[slug]?.accounts);
});

import.meta.hot?.dispose(() => {
  offPeers();
  offPool();
  offSwitched();
});
