import { create } from "zustand";
import { VideoSetupCheck, VideoSetupInstall } from "../../bridge/commands";
import { toast } from "../notifications/toast";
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

// The one-time setup a Video button asks for on its first click. It lives
// outside the window so an install keeps going, and still does what was asked,
// after the window is closed.
interface VideoSetupStore {
  // What the last check found.
  parts: VideoSetupPart[] | null;
  open: boolean;
  // What the click that asked for the setup was for, done when the install
  // finishes.
  then: AfterVideoSetup | null;
  running: boolean;
  runs: Partial<Record<VideoSetupPartId, VideoSetupRun>>;
  errors: Partial<Record<VideoSetupPartId, string>>;
}

export const useVideoSetup = create<VideoSetupStore>(() => ({
  parts: null,
  open: false,
  then: null,
  running: false,
  runs: {},
  errors: {},
}));

// What this Mac has now, or null where it can't be checked.
async function checkVideoSetup(): Promise<VideoSetupPart[] | null> {
  try {
    return (await VideoSetupCheck()) as VideoSetupPart[];
  } catch {
    return null;
  }
}

/** True when video can be made now; otherwise opens the setup window, which
 *  goes on to `then`, and resolves false. */
export async function ensureVideoReady(then: AfterVideoSetup): Promise<boolean> {
  const { parts: known, running } = useVideoSetup.getState();
  // Everything was there at the last check: later clicks skip checking.
  if (known && isVideoSetUp(known)) return true;
  if (!running) {
    const parts = await checkVideoSetup();
    // A Mac that can't be checked still lets the skill report what it lacks.
    if (!parts) return true;
    useVideoSetup.setState({ parts });
    if (isVideoSetUp(parts)) return true;
  }
  openVideoSetup(then);
  return false;
}

// The Video settings window's Setup row: what the Mac has now, unless an
// install is on its way.
export async function refreshVideoSetup(): Promise<void> {
  if (useVideoSetup.getState().running) return;
  const parts = await checkVideoSetup();
  if (parts) useVideoSetup.setState({ parts });
}

// The setup window, going on to `then` once it's done, or for the Mac as a
// whole. A running install keeps its rows.
export function openVideoSetup(then: AfterVideoSetup | null = null): void {
  if (useVideoSetup.getState().running) {
    useVideoSetup.setState(then ? { open: true, then } : { open: true });
    return;
  }
  useVideoSetup.setState({ open: true, then, runs: {}, errors: {} });
}

export function closeVideoSetup(): void {
  useVideoSetup.setState({ open: false });
}

// Installs each missing part in turn. A part that fails doesn't stop the rest:
// each one checks its own prerequisites and says which it's missing.
export async function installVideoSetup(): Promise<void> {
  const { parts, running } = useVideoSetup.getState();
  if (!parts || running) return;
  useVideoSetup.setState({ running: true, runs: {}, errors: {} });
  const mark = (id: VideoSetupPartId, run: VideoSetupRun, error?: string) =>
    useVideoSetup.setState((s) => ({
      runs: { ...s.runs, [id]: run },
      errors: error ? { ...s.errors, [id]: error } : s.errors,
    }));
  for (const id of videoSetupQueue(parts)) {
    mark(id, "installing");
    try {
      await VideoSetupInstall(id);
      mark(id, "done");
    } catch (err) {
      mark(id, "failed", String(err));
    }
  }
  // Where it can't be checked, the rows stay as they ran.
  const fresh = (await checkVideoSetup()) ?? parts;
  const { open, then, errors } = useVideoSetup.getState();
  useVideoSetup.setState({ parts: fresh, running: false });
  if (isVideoSetUp(fresh)) {
    useVideoSetup.setState({ open: false, then: null, runs: {}, errors: {} });
    then?.run();
    toast.success("Video is ready", { description: then?.says ?? "Any prompt can now come back as a narrated video." });
    return;
  }
  if (open) return;
  const failed = Object.keys(errors) as VideoSetupPartId[];
  toast.error("Video setup didn't finish", {
    description: failed.length ? `${failed.map((id) => VIDEO_SETUP_INFO[id].name).join(", ")} didn't install.` : undefined,
    action: { label: "Open", onClick: () => useVideoSetup.setState({ open: true }) },
  });
}
