"use client";

import { useRelease } from "@/components/release-context";
import type { DownloadSource } from "@/lib/analytics";
import type { DesktopOs } from "@/lib/downloads";
import {
  isDownloadPlatform,
  isMobilePlatform,
  offeredDownload,
  usePlatform,
} from "@/lib/use-platform";
import { DownloadSplitButton } from "./download-split-button";
import { HeroTrustLine } from "./hero-trust-line";
import { NoDownloadCard } from "./no-download-card";
import { OlderBuildNote } from "./older-build-note";
import { SendLinkCta } from "./send-link-cta";

// Detection only exists after hydration, so the server markup is the
// focused system's button (Apple Silicon by default). On a phone the swap to
// the send-link prompt keeps about the same height, and the min-height covers
// the shorter ARM Linux card.
const SHELL =
  "flex w-full flex-col items-center justify-center gap-4 min-h-[144px] sm:min-h-[97px]";
const COMPACT_SHELL = "flex flex-col items-center gap-3";

const BUTTON = "px-6 py-2 text-[15px] sm:px-7 sm:text-[16px]";
const COMPACT_BUTTON = "px-5 py-1.5 text-[14px]";

type Props = {
  source?: DownloadSource;
  // A page about one system keeps that system's download on the button for
  // every visitor; the other builds stay in its menu.
  focus?: DesktopOs;
  // For a row that names the release itself: the button alone, with no trust
  // line and no reserved height.
  compact?: boolean;
  // Beside something that already names the license and signing: the button
  // alone at full size.
  bare?: boolean;
};

export function HeroDownload({
  source = "hero",
  focus,
  compact = false,
  bare = false,
}: Props) {
  const platform = usePlatform();
  const { release } = useRelease();
  const shell = compact || bare ? COMPACT_SHELL : SHELL;
  const trust = !compact && !bare;

  if (isMobilePlatform(platform)) {
    return (
      <div className={shell}>
        <SendLinkCta />
        {trust && <HeroTrustLine entry={null} />}
      </div>
    );
  }

  const primary = offeredDownload(platform, focus);
  if (!primary) {
    return (
      <div className={shell}>
        <NoDownloadCard />
      </div>
    );
  }

  return (
    <div className={shell}>
      <DownloadSplitButton
        primary={primary}
        detected={isDownloadPlatform(platform) ? platform : null}
        release={release}
        source={source}
        className={compact ? COMPACT_BUTTON : BUTTON}
      />
      {trust && <HeroTrustLine entry={primary} />}
      <OlderBuildNote
        entry={primary}
        className={trust ? "-mt-2" : "max-w-64 text-center text-balance"}
      />
    </div>
  );
}
