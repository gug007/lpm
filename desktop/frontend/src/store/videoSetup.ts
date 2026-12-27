import { create } from "zustand";
import { PeerInvoke, PeerState, VideoSetupCheck, VideoSetupInstall } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { peerAlias, type PeerStateShape } from "../peer/usePeerState";
import {
  isVideoSetUp,
  videoSetupQueue,
  VIDEO_SETUP_INFO,
  type VideoSetupPart,
  type VideoSetupPartId,
  type VideoSetupRun,
} from "../videoSetup";

export interface AfterVideoSetup {
  run: () => void;
  /** What comes next, said once everything is in. */
  says: string;
}

// The one-time setup a Video button asks for on its first click, of one
// computer. It lives outside the window so an install keeps going, and still
// does what was asked, after the window is closed.
export interface VideoSetup {
  // What the last check found.
  parts: VideoSetupPart[] | null;
  // What the click that asked for the setup was for, done when the install
  // finishes.
  then: AfterVideoSetup | null;
  running: boolean;
  runs: Partial<Record<VideoSetupPartId, VideoSetupRun>>;
  errors: Partial<Record<VideoSetupPartId, string>>;
}

/** This computer's key; a paired one's is its slug. */
export const HERE = "";

const UNKNOWN: VideoSetup = { parts: null, then: null, running: false, runs: {}, errors: {} };

interface VideoSetupStore {
  computers: Record<string, VideoSetup>;
  // The computer the window is open for.
  open: string | null;
}

export const useVideoSetup = create<VideoSetupStore>(() => ({ computers: {}, open: null }));

const setupIn = ({ computers }: VideoSetupStore, computer: string) => computers[computer] ?? UNKNOWN;
/** What's known of `computer`'s setup now. */
export const videoSetupOf = (computer: string) => setupIn(useVideoSetup.getState(), computer);

export function useVideoSetupOf<T>(computer: string, pick: (setup: VideoSetup) => T): T {
  return useVideoSetup((s) => pick(setupIn(s, computer)));
}

/** Changes what's known of `computer`'s setup. */
export function patchVideoSetup(
  computer: string,
  change: Partial<VideoSetup> | ((setup: VideoSetup) => Partial<VideoSetup>),
): void {
  useVideoSetup.setState((s) => {
    const setup = setupIn(s, computer);
    const changed = typeof change === "function" ? change(setup) : change;
    return { computers: { ...s.computers, [computer]: { ...setup, ...changed } } };
  });
}

// What `computer` has now, or null where it can't be checked.
async function checkVideoSetup(computer: string): Promise<VideoSetupPart[] | null> {
  try {
    const found = computer === HERE ? VideoSetupCheck() : PeerInvoke(computer, "video_setup_check", {});
    return (await found) as VideoSetupPart[];
  } catch {
    return null;
  }
}

function installPart(computer: string, part: VideoSetupPartId): Promise<unknown> {
  return computer === HERE ? VideoSetupInstall(part) : PeerInvoke(computer, "video_setup_install", { part });
}

// The name of `computer` if its lpm is too old to be set up from here: it says an
// install failed after 30 seconds, while it goes on there.
async function tooOldToSetUp(computer: string): Promise<string | null> {
  if (computer === HERE) return null;
  const state = (await PeerState().catch(() => null)) as PeerStateShape | null;
  const peer = state?.peers.find((p) => p.slug === computer);
  return state && peer && !peer.supportsVideoSetup ? peerAlias(state.peers, computer) : null;
}

/** True when `computer` can make a video now; otherwise opens the setup window,
 *  which goes on to `then`, and resolves false. */
export async function ensureVideoReady(then: AfterVideoSetup, computer = HERE): Promise<boolean> {
  const { parts: known, running } = videoSetupOf(computer);
  // Everything was there at the last check: later clicks skip checking.
  if (known && isVideoSetUp(known)) return true;
  if (!running) {
    const parts = await checkVideoSetup(computer);
    // A computer that can't be checked still lets the skill report what it lacks.
    if (!parts) return true;
    patchVideoSetup(computer, { parts });
    if (isVideoSetUp(parts)) return true;
    const outdated = await tooOldToSetUp(computer);
    if (outdated) {
      toast.error(`Update lpm on ${outdated} to set up videos there`);
      return false;
    }
  }
  openVideoSetup(then, computer);
  return false;
}

// The Video settings window's Setup row: what the computer has now, unless an
// install is on its way.
export async function refreshVideoSetup(computer = HERE): Promise<void> {
  if (videoSetupOf(computer).running) return;
  const parts = await checkVideoSetup(computer);
  if (parts) patchVideoSetup(computer, { parts });
}

// The setup window, going on to `then` once it's done, or for the computer as a
// whole. A running install keeps its rows.
export function openVideoSetup(then: AfterVideoSetup | null = null, computer = HERE): void {
  patchVideoSetup(computer, (setup) =>
    setup.running ? { then: then ?? setup.then } : { then, runs: {}, errors: {} },
  );
  useVideoSetup.setState({ open: computer });
}

export function closeVideoSetup(): void {
  useVideoSetup.setState({ open: null });
}

// Installs each missing part in turn. A part that fails doesn't stop the rest:
// each one checks its own prerequisites and says which it's missing.
export async function installVideoSetup(computer = HERE): Promise<void> {
  const { parts, running } = videoSetupOf(computer);
  if (!parts || running) return;
  patchVideoSetup(computer, { running: true, runs: {}, errors: {} });
  const mark = (id: VideoSetupPartId, run: VideoSetupRun, error?: string) =>
    patchVideoSetup(computer, ({ runs, errors }) => ({
      runs: { ...runs, [id]: run },
      errors: error ? { ...errors, [id]: error } : errors,
    }));
  for (const id of videoSetupQueue(parts)) {
    mark(id, "installing");
    try {
      await installPart(computer, id);
      mark(id, "done");
    } catch (err) {
      mark(id, "failed", String(err));
    }
  }
  // Where it can't be checked, the rows stay as they ran.
  const fresh = (await checkVideoSetup(computer)) ?? parts;
  const { then, errors } = videoSetupOf(computer);
  const open = useVideoSetup.getState().open === computer;
  patchVideoSetup(computer, { parts: fresh, running: false });
  if (isVideoSetUp(fresh)) {
    if (open) closeVideoSetup();
    patchVideoSetup(computer, { then: null, runs: {}, errors: {} });
    then?.run();
    toast.success("Video is ready", { description: then?.says ?? "Any prompt can now come back as a narrated video." });
    return;
  }
  if (open) return;
  const failed = Object.keys(errors) as VideoSetupPartId[];
  toast.error("Video setup didn't finish", {
    description: failed.length ? `${failed.map((id) => VIDEO_SETUP_INFO[id].name).join(", ")} didn't install.` : undefined,
    action: { label: "Open", onClick: () => useVideoSetup.setState({ open: computer }) },
  });
}
