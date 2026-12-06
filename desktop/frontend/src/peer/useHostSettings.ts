import { useCallback, useEffect, useRef, useState } from "react";
import { PeerSettingsGet, PeerSettingsSet } from "../../bridge/commands";
import { settingsFromFile, type Settings } from "../store/settings";

// A paired machine's own settings, as far as it shares them (peersettings.rs).
// Null without a machine, while they load, and from one that doesn't share them.
export function useHostSettings(slug: string | null): Settings | null {
  return useEditableHostSettings(slug)[0];
}

// The same, with a change saved there and shown as the machine stored it.
export function useEditableHostSettings(
  slug: string | null,
): [Settings | null, (patch: Partial<Settings>) => Promise<void>] {
  const [settings, setSettings] = useState<Settings | null>(null);
  const shown = useRef(slug);
  shown.current = slug;

  useEffect(() => {
    setSettings(null);
    if (!slug) return;
    let cancelled = false;
    PeerSettingsGet(slug)
      .then((value) => {
        if (!cancelled) setSettings(settingsFromFile(value));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      if (!slug) return;
      const stored = await PeerSettingsSet(slug, patch);
      if (shown.current === slug) setSettings(settingsFromFile(stored));
    },
    [slug],
  );

  return [settings, update];
}
