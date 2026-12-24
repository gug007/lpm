import { EventsEmit, EventsOn } from "../bridge/runtime";
import { applySettingsOutsideStore } from "./settingsEffects";
import { loadSettings, onSettingsSaved } from "./store/settings";

const SAVED = "settings-saved";
const HERE = crypto.randomUUID();

// What a window saves about itself: the others keep their own.
const OWN_KEYS = new Set([
  "composerOpen",
  "detachedWindows",
  "lastSelectedProject",
  "sidebarWidth",
  "windowHeight",
  "windowWidth",
]);

// Every window holds its own copy of the settings, so one that saves tells the
// others which it changed, and they take those on.
export function shareSettingsWithOtherWindows(): () => void {
  const offSaved = onSettingsSaved((changed) => {
    const keys = changed.filter((key) => !OWN_KEYS.has(key));
    if (keys.length > 0) EventsEmit(SAVED, { from: HERE, keys });
  });
  const offElsewhere = EventsOn(SAVED, (saved: { from: string; keys: string[] }) => {
    if (saved.from === HERE) return;
    void loadSettings().then((settings) => {
      const theirs = Object.entries(settings).filter(([key]) => saved.keys.includes(key));
      applySettingsOutsideStore(Object.fromEntries(theirs));
    });
  });
  return () => {
    offSaved();
    offElsewhere();
  };
}
