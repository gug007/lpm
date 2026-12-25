import { create } from "zustand";
import type { SyncSource } from "../components/syncSource";
import { syncProjectCancel, syncProjectStart, type SyncDone, type SyncProgress } from "../syncApi";

// The first syncs this window has started or looked in on. They run in the app, not
// in the dialog, which can close and open again on one that is still going.

export interface FirstSync extends SyncSource {
  /// Null until the app has answered with it.
  id: string | null;
  progress: SyncProgress | null;
  /// Why it ended. Kept only while the dialog that says it is open.
  error: string;
  cancelling: boolean;
}

/// How a first sync ended. `shown` when the dialog is open on it, and says so.
export interface FirstSyncEnd {
  done: SyncDone;
  shown: boolean;
}

interface FirstSyncsState {
  syncs: Record<string, FirstSync>;
  /// The one the dialog is open on.
  shown: string | null;
}

export const useFirstSyncs = create<FirstSyncsState>(() => ({ syncs: {}, shown: null }));

const keyOf = ({ slug, sourceRoot }: Pick<SyncSource, "slug" | "sourceRoot">) => `${slug}\n${sourceRoot}`;

// News of a run can come before the answer that names it.
let earlyProgress = new Map<string, SyncProgress>();
let earlyDone: SyncDone[] = [];

const isUnnamed = (sync: FirstSync | undefined) => sync !== undefined && sync.id === null && !sync.error;
const anyUnnamed = () => Object.values(useFirstSyncs.getState().syncs).some(isUnnamed);

let tell: (end: FirstSyncEnd) => void = () => {};

export function onFirstSyncEnd(listener: (end: FirstSyncEnd) => void): () => void {
  tell = listener;
  return () => {
    if (tell === listener) tell = () => {};
  };
}

function patch(key: string, change: Partial<FirstSync>) {
  useFirstSyncs.setState(({ syncs }) => (syncs[key] ? { syncs: { ...syncs, [key]: { ...syncs[key], ...change } } } : {}));
}

function remove(key: string) {
  useFirstSyncs.setState(({ syncs, shown }) => {
    const { [key]: _, ...rest } = syncs;
    return { syncs: rest, shown: shown === key ? null : shown };
  });
}

const keyOfRun = (id: string) =>
  Object.entries(useFirstSyncs.getState().syncs).find(([, sync]) => sync.id === id)?.[0];

/// Opens the dialog on a project's first sync, starting it unless it is running:
/// the app answers with the run it has, so this can't start a second one either.
export async function openFirstSync(source: SyncSource): Promise<void> {
  const key = keyOf(source);
  const known = useFirstSyncs.getState().syncs[key];
  if (known && !known.error) {
    useFirstSyncs.setState({ shown: key });
    return;
  }
  const fresh: FirstSync = { ...source, id: null, progress: null, error: "", cancelling: false };
  useFirstSyncs.setState(({ syncs }) => ({ syncs: { ...syncs, [key]: fresh }, shown: key }));
  try {
    const id = await syncProjectStart(source.slug, source.sourceRoot, source.remoteName);
    patch(key, { id, progress: earlyProgress.get(id) ?? null });
    if (useFirstSyncs.getState().syncs[key]?.cancelling) void syncProjectCancel(id);
  } catch (err) {
    end(key, { id: "", ok: false, error: String(err), source });
  }
  if (!anyUnnamed()) earlyProgress = new Map();
  const waited = earlyDone;
  earlyDone = [];
  waited.forEach(noteFirstSyncDone);
}

/// Leaves the dialog. The sync goes on.
export function hideFirstSync() {
  const { shown, syncs } = useFirstSyncs.getState();
  if (!shown) return;
  if (syncs[shown]?.error) remove(shown);
  else useFirstSyncs.setState({ shown: null });
}

export async function cancelFirstSync(): Promise<void> {
  const { shown, syncs } = useFirstSyncs.getState();
  if (!shown || syncs[shown].cancelling) return;
  patch(shown, { cancelling: true });
  const { id } = syncs[shown];
  if (!id) return;
  try {
    await syncProjectCancel(id);
  } catch (err) {
    patch(shown, { cancelling: false });
    throw err;
  }
}

export function noteFirstSyncProgress(progress: SyncProgress) {
  const key = keyOfRun(progress.id);
  if (key) patch(key, { progress });
  else if (anyUnnamed()) earlyProgress.set(progress.id, progress);
}

export function noteFirstSyncDone(done: SyncDone) {
  const key = keyOfRun(done.id);
  const maybe = done.source && useFirstSyncs.getState().syncs[keyOf(done.source)];
  if (!key && isUnnamed(maybe)) earlyDone.push(done);
  else end(key, done);
}

function end(key: string | undefined, done: SyncDone) {
  const { syncs, shown } = useFirstSyncs.getState();
  const open = key !== undefined && shown === key;
  if (key && open && done.error && !syncs[key].cancelling) patch(key, { error: done.error });
  else if (key) remove(key);
  tell({ done, shown: open });
}
