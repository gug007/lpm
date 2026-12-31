import { create } from "zustand";
import { toast } from "../notifications/toast";
import {
  PeerCancelMacUpdate,
  PeerMacUpdateImpact,
  PeerScheduleMacUpdate,
  PeerUnscheduleMacUpdate,
  PeerUpdateMac,
} from "../../bridge/commands";
import { peerRawName, peerSlugOf } from "../peer/markers";
import type { ProjectInfo } from "../types";
import { normalizeImpact, withActionLabels, type UpdateImpact } from "../updateImpact";
import {
  reconnectOutcome,
  startedAfterWaiting,
  withProgress,
  type MacUpdate,
  type MacUpdatePeer,
} from "../peer/macUpdate";

// Updates this Mac is running on paired Macs, by slug. Shared so the sidebar
// header and the Connections row show the same one, whichever started it.
export const useMacUpdates = create<Record<string, MacUpdate>>(() => ({}));

/** How long "Updated to …" stays on the line. */
const DONE_FOR_MS = 4000;
/** How long a Mac that dropped mid-update has to come back before this Mac
 *  stops saying it is restarting. */
const GIVE_UP_MS = 3 * 60 * 1000;

/** Updates waiting on a Mac, which start there with nobody here asking. */
const waiting = new Map<string, Pick<MacUpdate, "name" | "from" | "target">>();
/** Ones that waited, started and stopped short: why comes right after. */
const stopped = new Map<string, string>();

const giveUps = new Map<string, ReturnType<typeof setTimeout>>();

function set(slug: string, update: MacUpdate | undefined) {
  useMacUpdates.setState((all) => {
    const next = { ...all };
    if (update) next[slug] = update;
    else delete next[slug];
    return next;
  }, true);
  if (update?.phase !== "reconnecting") {
    clearTimeout(giveUps.get(slug));
    giveUps.delete(slug);
  }
}

function patch(slug: string, change: (update: MacUpdate) => MacUpdate) {
  const update = useMacUpdates.getState()[slug];
  if (update) set(slug, change(update));
}

function startReconnecting(slug: string) {
  const update = useMacUpdates.getState()[slug];
  if (!update || update.phase === "done") return;
  if (update.phase !== "reconnecting") set(slug, { ...update, phase: "reconnecting" });
  if (giveUps.has(slug)) return;
  giveUps.set(
    slug,
    setTimeout(() => {
      giveUps.delete(slug);
      const update = useMacUpdates.getState()[slug];
      if (update?.phase !== "reconnecting") return;
      set(slug, undefined);
      toast.error(`${update.name} hasn't come back`, {
        description: update.installed
          ? `lpm was restarting there to finish updating to ${update.target}.`
          : "The connection dropped while it was updating.",
      });
    }, GIVE_UP_MS),
  );
}

/** What updating a paired Mac now would stop there; null when it can't say. */
export async function macUpdateImpact(slug: string, projects: ProjectInfo[]): Promise<UpdateImpact | null> {
  const raw: unknown = await PeerMacUpdateImpact(slug).catch(() => null);
  if (!raw) return null;
  const there = projects
    .filter((p) => peerSlugOf(p.name) === slug)
    .map((p) => ({ ...p, name: peerRawName(p.name) }));
  return withActionLabels(normalizeImpact(raw), there);
}

/** Update a paired Mac once nothing its restart would stop is running. The Mac
 *  waits by itself, so this one can go away meanwhile. */
export async function scheduleMacUpdate(slug: string, name: string) {
  await PeerScheduleMacUpdate(slug).catch((err: unknown) => {
    toast.error(`Couldn't update ${name}`, { description: String(err) });
  });
}

export async function unscheduleMacUpdate(slug: string) {
  if (await PeerUnscheduleMacUpdate(slug).catch(() => false)) waiting.delete(slug);
}

/** Install the latest lpm on a paired Mac. It restarts lpm there without asking
 *  anyone there, which is the point: the Mac is this person's own. */
export async function startMacUpdate(slug: string, name: string, from: string, target: string) {
  if (useMacUpdates.getState()[slug]) return;
  set(slug, {
    name,
    phase: "checking",
    progress: -1,
    from,
    target,
    installed: false,
    cancelling: false,
  });
  try {
    const outcome = await PeerUpdateMac(slug);
    if (outcome === "cancelled") set(slug, undefined);
    else startReconnecting(slug);
  } catch (err) {
    set(slug, undefined);
    toast.error(`Couldn't update ${name}`, { description: String(err) });
  }
}

export async function cancelMacUpdate(slug: string) {
  patch(slug, (u) => ({ ...u, cancelling: true }));
  const stopping = await PeerCancelMacUpdate(slug).catch(() => false);
  if (!stopping) patch(slug, (u) => ({ ...u, cancelling: false }));
}

export function noteMacUpdateProgress(step: { slug?: unknown; phase?: unknown; progress?: unknown; error?: unknown }) {
  if (typeof step.slug !== "string") return;
  const { slug } = step;
  const update = useMacUpdates.getState()[slug];
  const waited = waiting.get(slug);
  if (typeof step.error === "string") {
    const name = stopped.get(slug);
    stopped.delete(slug);
    if (name) toast.error(`Couldn't update ${name}`, { description: step.error });
  } else if (!update && waited) {
    const started = startedAfterWaiting(waited, step);
    if (!started) return;
    waiting.delete(slug);
    stopped.delete(slug);
    set(slug, started);
  } else if (update?.waited && step.phase === "idle" && update.phase !== "reconnecting" && update.phase !== "done") {
    stopped.set(slug, update.name);
    set(slug, undefined);
  } else {
    patch(slug, (u) => withProgress(u, step));
  }
}

function noteWaits(peers: ReconciledPeer[]) {
  for (const peer of peers) {
    if (!peer.connected || !peer.updateWait) continue;
    waiting.set(peer.slug, {
      name: peer.alias || peer.host || peer.slug,
      from: peer.version ?? "",
      target: peer.updateWait.version,
    });
  }
}

type ReconciledPeer = MacUpdatePeer & { slug: string; alias?: string; host?: string };

/** Square every running update with what its Mac now reports: gone quiet,
 *  back on the new release, or back without it. */
export function reconcileMacUpdates(peers: ReconciledPeer[]) {
  noteWaits(peers);
  const bySlug = new Map(peers.map((p) => [p.slug, p]));
  for (const [slug, update] of Object.entries(useMacUpdates.getState())) {
    const peer = bySlug.get(slug);
    if (!peer) {
      set(slug, undefined);
      continue;
    }
    if (!peer.connected && update.phase !== "reconnecting" && update.phase !== "done") {
      startReconnecting(slug);
      continue;
    }
    const outcome = reconnectOutcome(update, peer);
    if (outcome === "landed") {
      set(slug, { ...update, phase: "done" });
      toast.success(`${update.name} is on lpm ${peer.version}`);
      setTimeout(() => {
        if (useMacUpdates.getState()[slug]?.phase === "done") set(slug, undefined);
      }, DONE_FOR_MS);
    } else if (outcome === "lost") {
      set(slug, undefined);
      if (update.installed) toast.error(`${update.name} restarted without updating`);
    }
  }
}
