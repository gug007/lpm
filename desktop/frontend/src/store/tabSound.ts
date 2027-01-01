import { create } from "zustand";

/** The tab a sound plays in. */
export interface SoundTab {
  projectName: string;
  terminalId: string;
}

// The tabs with a sound playing, by what plays it: a video in a chat or a Files
// tab, or the one player the chats' sounds share.
export const useTabSoundStore = create<{ tabs: ReadonlyMap<object, SoundTab> }>(() => ({ tabs: new Map() }));

export function setTabSound(player: object, tab: SoundTab | null): void {
  const { tabs } = useTabSoundStore.getState();
  const was = tabs.get(player);
  if (was?.terminalId === tab?.terminalId && was?.projectName === tab?.projectName) return;
  const next = new Map(tabs);
  if (tab) next.set(player, tab);
  else next.delete(player);
  useTabSoundStore.setState({ tabs: next });
}

const followed = new WeakMap<HTMLMediaElement, SoundTab>();

const isHeard = (el: HTMLMediaElement) => !el.paused && !el.ended && !el.muted && el.volume > 0;

/** Keeps `tab` marked while `el`, which just started playing, can be heard. It
 *  listens to the element itself: one taken off the page pauses only once
 *  nothing around it hears its events. */
export function followTabSound(el: HTMLMediaElement, tab: SoundTab): void {
  const known = followed.has(el);
  followed.set(el, tab);
  const check = () => setTabSound(el, isHeard(el) ? (followed.get(el) ?? null) : null);
  check();
  if (known) return;
  for (const event of ["play", "playing", "pause", "ended", "volumechange"]) el.addEventListener(event, check);
  el.addEventListener("emptied", () => setTabSound(el, null));
}

/** Whether a sound is playing in `terminalId`'s tab. */
export function useTabPlays(terminalId: string | null): boolean {
  return useTabSoundStore((s) => {
    for (const tab of s.tabs.values()) if (tab.terminalId === terminalId) return true;
    return false;
  });
}

/** A tab of `projects` playing a sound that isn't one of the `listed` ones, so
 *  the row it belongs under has to say so; otherwise null. */
export function useUnlistedSound(projects: string[], listed: (string | null)[]): string | null {
  return useTabSoundStore((s) => {
    for (const { projectName, terminalId } of s.tabs.values()) {
      if (projects.includes(projectName) && !listed.includes(terminalId)) return terminalId;
    }
    return null;
  });
}
