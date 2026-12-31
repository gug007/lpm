// Runtime wiring that sits between the command/event bridges and the peer
// transport. The routing DECISIONS live in ./router (pure, unit-tested); this
// module performs the side effects: forwarding invokes over the peer WS,
// attaching to remote terminals, merging project lists, and demultiplexing the
// per-peer event stream. Imports only the Tauri API + pure peer modules, so it
// never forms a cycle with bridge/commands.js or bridge/runtime.js.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ProjectInfo } from "../types";
import type { JobInfo } from "../jobsFormat";
import { oneRowPerJob } from "../jobsMachines";
import { liftAILimit } from "../aiLimitError";
import { prefixName } from "./markers";
import { beginPeerStart, claimPeerTerminal, endPeerStart } from "./hostTerminals";
import {
  GLOBAL_PEER_EVENTS,
  SERVER_LOGIN_COMMANDS,
  START_TERMINAL_CMDS,
  findAgreedSlug,
  isLocalOnlyCommand,
  mergeProjectLists,
  stripArgs,
  translatePeerEventPayload,
  translateResult,
} from "./router";
import { MACHINE } from "../machineWords";
import { isLinuxHost } from "./platform";
import { notePeers, rememberPeerProjects } from "./awayProjects";

export { GLOBAL_PEER_EVENTS };

interface PeerMeta {
  slug: string;
  connected: boolean;
  alias: string;
  server: boolean;
}

export type ConnectedPeer = Pick<PeerMeta, "slug" | "alias" | "server">;

let peers: PeerMeta[] = [];
// Last good translated project list per peer and when it came, served when a
// live list_projects call fails or is slow so a hiccup doesn't blank the sidebar.
const peerListCache = new Map<string, { list: ProjectInfo[]; at: number }>();
// The list call each peer is still answering, by command and peer. Every
// listing shares it: a peer that stopped answering holds one call open, not one
// per refresh.
const pendingPeerLists = new Map<string, { call: Promise<unknown>; startedAt: number }>();
// Each peer's last answered automation list: it stands in while the peer is
// slow, and (marked offline) while it can't be reached, so a host dropping off
// doesn't read as its automations being gone.
const peerJobsCache = new Map<string, JobInfo[]>();
let registryStarted = false;
// Whether a peer_state call has ever landed. Until one has, an empty `peers`
// means "not known yet", NOT "nothing is paired" — see loadRegistry.
let registryLoaded = false;
let registryLoading: Promise<void> | null = null;
// Notified AFTER `peers` is refreshed so tap reconciliation sees fresh state.
const peerChangeListeners = new Set<() => void>();

// How long list_projects waits for a registry it hasn't loaded yet. Bounded so a
// stalled peer_state can only delay the remote rows, never the local ones.
const REGISTRY_WAIT_MS = 2_000;
// How long a listing waits on one peer's call. A Mac that stopped answering
// would otherwise hold back every project's status, this Mac's own included.
const PEER_LIST_WAIT_MS = 4_000;
// A cached list older than this no longer says what that Mac's agents are doing.
const PEER_STATUS_FRESH_MS = 15_000;

async function refreshPeers(): Promise<void> {
  try {
    const state = await invoke("peer_state");
    const list = ((state as { peers?: unknown[] } | null)?.peers ?? []) as {
      slug: string;
      connected: boolean;
      alias?: string;
      host?: string;
      platform?: string;
      headless?: boolean;
    }[];
    peers = list.map((p) => ({
      slug: p.slug,
      connected: !!p.connected,
      alias: p.alias || p.host || MACHINE.anotherMachine,
      server: isLinuxHost(p),
    }));
    const present = new Set(peers.map((p) => p.slug));
    for (const cache of [peerListCache, peerJobsCache]) {
      for (const slug of [...cache.keys()]) {
        if (!present.has(slug)) cache.delete(slug);
      }
    }
    notePeers(peers);
    registryLoaded = true;
  } catch {
    /* peer server not ready yet; keep last known and let the next caller retry */
  }
}

// Reload the peer set, THEN fan out to subscribers. Ordering is load-bearing:
// a subscriber's reconcile reads the module-level `peers`, so it must run only
// after the fresh state is applied — otherwise a just-connected peer (whose
// state-changed event fires while `peers` still shows it disconnected) is never
// tapped and its forwarded events never arrive.
function reloadAndNotify(): Promise<void> {
  return refreshPeers().then(() => {
    for (const cb of peerChangeListeners) cb();
  });
}

// The first successful load, shared by every caller that needs connectivity
// before it can act on it. Retried on the next call rather than latched: a
// `peer-state-changed` is emitted only when a connection actually changes, so a
// peer that is already up — which is every peer after a webview reload — sends
// nothing that would prompt a second attempt.
function loadRegistry(): Promise<void> {
  if (registryLoaded) return Promise.resolve();
  if (!registryLoading) {
    registryLoading = reloadAndNotify().finally(() => {
      registryLoading = null;
    });
  }
  return registryLoading;
}

// Idempotent, browser-only. Safe to call from any entry point; a no-op under
// test/SSR where there is no Tauri runtime.
function ensureRegistry(): void {
  if (registryStarted || typeof window === "undefined") return;
  registryStarted = true;
  void loadRegistry();
  listen("peer-state-changed", () => void reloadAndNotify()).catch(() => {});
}

function onPeersChanged(cb: () => void): () => void {
  ensureRegistry();
  peerChangeListeners.add(cb);
  return () => peerChangeListeners.delete(cb);
}

function connectedSlugs(): string[] {
  ensureRegistry();
  return peers.filter((p) => p.connected).map((p) => p.slug);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// list_projects runs off the main thread (it queries the session daemon) while peer_state
// runs on it, so at page load — a cold start and, far more visibly, every webview
// reload — the local listing routinely lands before the registry knows a peer
// exists. Fanning out at that moment returns a local-only list: every remote
// project drops out of the sidebar, and since the peer never changes state there
// is no event to put them back. So wait for the registry, with the local listing
// already in flight.
async function routedListProjects(): Promise<ProjectInfo[]> {
  ensureRegistry();
  const listing = invoke("list_projects") as Promise<ProjectInfo[] | null>;
  if (!registryLoaded) await Promise.race([loadRegistry(), delay(REGISTRY_WAIT_MS)]);
  const local = (await listing) ?? [];
  const peerLists = await Promise.all(connectedSlugs().map(listPeerProjects));
  return mergeProjectLists(local, peerLists);
}

// A peer's answer to a list command, kept by `keep` when it lands; "failed"
// when the call errs, "slow" when it doesn't land within the wait.
async function peerListAnswer<T>(
  cmd: string,
  slug: string,
  keep: (answer: T) => void,
): Promise<T | "failed" | "slow"> {
  const id = `${cmd}:${slug}`;
  let entry = pendingPeerLists.get(id);
  if (!entry) {
    const call = invoke("peer_invoke", { slug, cmd, args: {} }).then((raw) => {
      const answer = translateResult(cmd, slug, raw) as T;
      keep(answer);
      return answer;
    });
    const started = { call, startedAt: Date.now() };
    pendingPeerLists.set(id, started);
    void call
      .catch(() => {})
      .finally(() => {
        if (pendingPeerLists.get(id) === started) pendingPeerLists.delete(id);
      });
    entry = started;
  }
  const budget = Math.max(0, entry.startedAt + PEER_LIST_WAIT_MS - Date.now());
  const slow = delay(budget).then(() => "slow" as const);
  return (Promise.race([entry.call, slow]) as Promise<T | "slow">).catch(() => "failed" as const);
}

async function listPeerProjects(slug: string): Promise<ProjectInfo[]> {
  const answer = await peerListAnswer<ProjectInfo[]>("list_projects", slug, (list) => {
    peerListCache.set(slug, { list, at: Date.now() });
    rememberPeerProjects(slug, list);
  });
  return typeof answer === "string" ? cachedPeerList(slug) : answer;
}

// Whether a peer has answered list_projects at least once: until it has, an
// empty list from it means "not known yet", not "no projects".
export function hasPeerListing(slug: string): boolean {
  return peerListCache.has(slug);
}

// What a peer that hasn't answered said last: its projects stay listed, but
// statuses that old would show its agents frozen as they were, as if live.
function cachedPeerList(slug: string): ProjectInfo[] {
  const cached = peerListCache.get(slug);
  if (!cached) return [];
  const gone = Date.now() - cached.at < PEER_STATUS_FRESH_MS ? {} : { statusEntries: [], seenEntries: [] };
  return cached.list.map((project) => ({ ...project, ...gone, statusUnknown: true }));
}

// Every automation there is: this Mac's own and each connected host's, which
// that host lists itself. A host that doesn't answer doesn't hold back the
// rest: what it listed last stands in for it, as it was while it's only slow,
// and marked offline and not running once it can't be reached. An automation
// config sync put on several of them is listed once, from the one that runs it.
async function routedListAllJobs(): Promise<unknown[]> {
  ensureRegistry();
  const listing = invoke("list_all_jobs") as Promise<unknown[] | null>;
  if (!registryLoaded) await Promise.race([loadRegistry(), delay(REGISTRY_WAIT_MS)]);
  const peerRows = await Promise.all(
    peers.map(async ({ slug, connected }) => {
      const cached = peerJobsCache.get(slug) ?? [];
      const offline = () => cached.map((row) => ({ ...row, offline: true, running: false }));
      if (!connected) return offline();
      const answer = await peerListAnswer<JobInfo[]>("list_all_jobs", slug, (rows) => peerJobsCache.set(slug, rows));
      // The call fails at once when the peer just dropped, before `peers` says so.
      if (answer === "failed") return offline();
      return answer === "slow" ? cached : answer;
    }),
  );
  return oneRowPerJob([...(((await listing) ?? []) as JobInfo[]), ...peerRows.flat()]);
}

// "Mark all as read" reads every machine's automations, as the list shows them.
async function routedMarkAllJobsSeen(): Promise<void> {
  ensureRegistry();
  await Promise.all([
    invoke("mark_all_jobs_seen"),
    ...connectedSlugs().map((slug) =>
      invoke("peer_invoke", { slug, cmd: "mark_all_jobs_seen", args: {} }).catch(() => {}),
    ),
  ]);
}

async function dispatchToPeer(
  cmd: string,
  slug: string,
  strippedArgs: Record<string, unknown>,
  originalArgs: unknown,
): Promise<unknown> {
  const starting = START_TERMINAL_CMDS.has(cmd);
  if (starting) beginPeerStart(slug);
  // The host brings a tab this Mac opens there back after it restarts, where
  // the host follows (hostFollows); this Mac then leaves that to it.
  const args = starting ? { ...strippedArgs, restoreHere: true } : strippedArgs;
  let value: unknown;
  try {
    value = await invoke("peer_invoke", { slug, cmd, args });
  } finally {
    if (starting) endPeerStart(slug);
  }
  if (starting) {
    // start_terminal_for_config returns a TerminalLaunch object; the other
    // start commands return the bare id. Prefix the id either way and keep
    // the surrounding shape intact.
    const launch =
      value !== null && typeof value === "object" ? (value as { id?: unknown }) : null;
    const prefixedId = prefixName(slug, String(launch ? (launch.id ?? "") : value));
    claimPeerTerminal(prefixedId);
    // Deliberately no subscribe here. The pane that renders this terminal
    // subscribes when it mounts, and only it can say whether its emulator may
    // resume — subscribing from here would have to guess, and guessing wrong is
    // either a garbled screen or a second full replay. Nothing is missed in
    // between: the host keeps every terminal's recent output in a ring and
    // replays it to whoever subscribes, whereas output pushed before the pane
    // exists arrives with no listener and is simply dropped.
    return launch ? { ...launch, id: prefixedId } : prefixedId;
  }
  if (cmd === "stop_terminal") {
    const id = (originalArgs as { id?: unknown } | null)?.id;
    if (typeof id === "string") invoke("peer_term_detach", { id }).catch(() => {});
    return value;
  }
  return translateResult(cmd, slug, value);
}

// The single interception point for every command. bridge/commands.js routes
// all of its wrappers through here. A run that stopped at a Claude limit, here
// or on a paired machine, rejects with an AILimitError its window can offer
// another account from.
export function routedInvoke(cmd: string, args?: unknown): Promise<unknown> {
  return route(cmd, args).catch((err: unknown) => Promise.reject(liftAILimit(err)));
}

// Whether a paired computer is a server (a Linux host with no screen).
function isServerPeer(slug: string): boolean {
  return peers.some((p) => p.slug === slug && p.server);
}

function route(cmd: string, args?: unknown): Promise<unknown> {
  ensureRegistry();
  if (cmd === "list_projects") return routedListProjects();
  if (cmd === "list_all_jobs") return routedListAllJobs();
  if (cmd === "mark_all_jobs_seen") return routedMarkAllJobsSeen();
  if (isLocalOnlyCommand(cmd)) return invoke(cmd, args as Record<string, unknown> | undefined);
  let slug: string | null;
  try {
    slug = findAgreedSlug(args);
  } catch (err) {
    return Promise.reject(err);
  }
  if (!slug || (SERVER_LOGIN_COMMANDS.has(cmd) && isServerPeer(slug))) {
    return invoke(cmd, args as Record<string, unknown> | undefined);
  }
  return dispatchToPeer(cmd, slug, stripArgs(args), args);
}

// Event demultiplexing for bridge/runtime.js. For a subscription to one of the
// forwarded global events, also tap every connected peer's stream and invoke
// the same callback with the payload translated.
export function subscribePeerGlobalEvent(
  name: string,
  callback: (payload: unknown) => void,
): () => void {
  return subscribeEveryPeer(name, (slug, payload) =>
    callback(translatePeerEventPayload(name, slug, payload)),
  );
}

// Calls `callback` with the connected peers now, once they are known, and
// whenever they change.
export function watchConnectedPeers(callback: (peers: ConnectedPeer[]) => void): () => void {
  const notify = () =>
    callback(peers.filter((p) => p.connected).map(({ slug, alias, server }) => ({ slug, alias, server })));
  const off = onPeersChanged(notify);
  if (registryLoaded) notify();
  return off;
}

// What this computer calls the peer with this slug, for words written once
// rather than kept up to date; null while the peers aren't known yet.
export function peerNameNow(slug: string): string | null {
  return peers.find((p) => p.slug === slug)?.alias || null;
}

// Taps every connected peer's `peer-evt-{slug}` wrapper stream for one event,
// untranslated, naming the peer it came from. Taps are reconciled as peers
// connect/disconnect.
export function subscribeEveryPeer(
  name: string,
  callback: (slug: string, payload: unknown) => void,
): () => void {
  ensureRegistry();
  if (typeof window === "undefined") return () => {};
  const taps = new Map<string, { fn: (() => void) | null }>();
  let disposed = false;

  const addTap = (slug: string) => {
    if (taps.has(slug)) return;
    const holder: { fn: (() => void) | null } = { fn: null };
    taps.set(slug, holder);
    listen(`peer-evt-${slug}`, (event) => {
      const d = event.payload as { name?: string; payload?: unknown } | null;
      if (!d || d.name !== name) return;
      callback(slug, d.payload);
    })
      .then((un) => {
        if (disposed || !taps.has(slug)) un();
        else holder.fn = un;
      })
      .catch(() => {});
  };

  const reconcile = () => {
    const active = new Set(connectedSlugs());
    for (const slug of active) addTap(slug);
    for (const [slug, holder] of [...taps]) {
      if (!active.has(slug)) {
        holder.fn?.();
        taps.delete(slug);
      }
    }
  };
  reconcile();
  // Re-tap whenever the peer set changes; onPeersChanged fires only after the
  // fresh state is applied, so reconcile always sees up-to-date connectivity.
  const offPeers = onPeersChanged(reconcile);

  return () => {
    disposed = true;
    offPeers();
    for (const [, holder] of taps) holder.fn?.();
    taps.clear();
  };
}
