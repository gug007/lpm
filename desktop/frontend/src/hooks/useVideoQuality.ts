import { useSettingsStore } from "../store/settings";
import { HERE, useVideoSetupOf } from "../store/videoSetup";
import { DEFAULT_VIDEO_QUALITY, type VideoQuality } from "../videoQuality";

/** This computer's explaincast is from before it had qualities to pick. */
export const useNoVideoQuality = (): boolean =>
  useVideoSetupOf(HERE, (s) => s.parts?.some((part) => part.id === "skill" && part.noQuality === true) ?? false);

/** The quality every new video starts with: the normal one while there's none to pick. */
export function useUsualVideoQuality(): VideoQuality {
  const none = useNoVideoQuality();
  const saved = useSettingsStore((s) => s.videoQuality);
  return none ? DEFAULT_VIDEO_QUALITY : (saved ?? DEFAULT_VIDEO_QUALITY);
}
