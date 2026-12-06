import { PickAudioFile, PlaySoundPreview } from "../bridge/commands";
import { projectPolicy, withProjectPolicy, type ProjectNotify } from "./projectNotify";
import { getSettings, useSettingsStore } from "./store/settings";

export interface NotifyTarget {
  name: string;
  // The project it was duplicated from, which it follows until it has its own.
  original?: string | null;
}

/** Change `target`'s setting, starting from what it has now (its original's
 *  while it follows one). `null` makes it follow again, or go back to normal. */
export function setProjectNotify(target: NotifyTarget, patch: Partial<ProjectNotify> | null) {
  const map = getSettings().projectNotify;
  const now = Date.now();
  const next = patch === null ? null : { ...projectPolicy(map, target.name, target.original), ...patch };
  const projectNotify = withProjectPolicy(map, target.name, next, now, Boolean(target.original));
  void useSettingsStore.getState().update({ projectNotify });
}

export const muteProject = (target: NotifyTarget, until: number) => setProjectNotify(target, { mutedUntil: until });

export const unmuteProject = (target: NotifyTarget) => setProjectNotify(target, { mutedUntil: undefined });

/** Play what a project would sound like when an agent needs you: its own
 *  sound, or Settings'. */
export function previewProjectSound(sound: string | undefined) {
  void PlaySoundPreview(sound ?? getSettings().waitingSound ?? "chime", "waiting");
}

/** Give `target` its own sound, letting it be heard as it's picked. */
export function setProjectSound(target: NotifyTarget, sound: string | undefined) {
  previewProjectSound(sound);
  setProjectNotify(target, { sound });
}

/** Ask for an audio file to be `target`'s sound. From a button, never a
 *  <select>'s change handler: opening the native dialog there deadlocks the
 *  WKWebView. */
export async function pickProjectSoundFile(target: NotifyTarget) {
  const picked = await PickAudioFile().catch(() => "");
  if (picked) setProjectSound(target, picked);
}
