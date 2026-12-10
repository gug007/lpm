import { useCallback, useEffect, useState } from "react";
import { VideoSettingsInfo } from "../../bridge/commands";
import { generateKeysOf, type GenerateKeys } from "../generate";

// What video_settings_info reports about this Mac: which of videos' own keys
// are saved (never the keys), and where videos go.
export interface VideoSettingsInfoValue {
  keys: GenerateKeys;
  videosDir: string | null;
}

function infoOf(value: unknown): VideoSettingsInfoValue | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { keys?: unknown; videosDir?: string | null };
  return {
    keys: generateKeysOf(v.keys),
    videosDir: v.videosDir ?? null,
  };
}

// Null until the first answer, and where there is none (off a Mac, the demo).
export function useVideoSettingsInfo(): { info: VideoSettingsInfoValue | null; refresh: () => void } {
  const [info, setInfo] = useState<VideoSettingsInfoValue | null>(null);
  const refresh = useCallback(() => {
    VideoSettingsInfo()
      .then((next) => setInfo(infoOf(next)))
      .catch(() => setInfo(null));
  }, []);
  useEffect(refresh, [refresh]);
  return { info, refresh };
}
