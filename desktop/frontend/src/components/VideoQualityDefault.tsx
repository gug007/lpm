import { useState } from "react";
import { useNoVideoQuality, useUsualVideoQuality } from "../hooks/useVideoQuality";
import { saveSettings } from "../store/settings";
import { savedVideoQuality, VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";

// Under a quality picked for one video: that it's the usual one, or a box that
// makes it so. Once ticked it stays, to untick and go back to the one before.
export function VideoQualityDefault({ quality }: { quality: VideoQuality }) {
  const usual = useUsualVideoQuality();
  const none = useNoVideoQuality();
  const [made, setMade] = useState<{ from: VideoQuality; to: VideoQuality } | null>(null);
  const { name } = VIDEO_QUALITY_INFO[quality];
  const ticked = made?.to === quality && usual === quality;

  const tick = (on: boolean) => {
    setMade(on ? { from: usual, to: quality } : null);
    void saveSettings({ videoQuality: savedVideoQuality(on || !made ? quality : made.from) });
  };

  const line = "flex h-[18px] items-center text-[11.5px] leading-none text-[var(--text-muted)]";
  if (none) return <span className={line}>Update the explaincast skill to pick a quality</span>;
  if (quality === usual && !ticked) return <span className={line}>{name} is your default</span>;
  return (
    <label className={`${line} cursor-pointer gap-1.5 self-start transition-colors hover:text-[var(--text-primary)]`}>
      <input
        type="checkbox"
        checked={ticked}
        onChange={(e) => tick(e.target.checked)}
        className="h-3 w-3 accent-[var(--accent-violet)]"
      />
      Make {name} the default
    </label>
  );
}
