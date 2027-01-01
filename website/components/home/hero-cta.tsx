"use client";

import { useState, type ReactNode } from "react";
import { Play } from "lucide-react";
import { LessonVideoDialog } from "@/components/lesson-video-dialog";
import { PhoneStoreButton } from "@/components/phone-store-button";
import { useRelease } from "@/components/release-context";
import type { AppStoreSource, DownloadSource } from "@/lib/analytics";
import { DEMO_ANCHOR, lessonPath } from "@/lib/links";
import {
  isDownloadPlatform,
  isMobilePlatform,
  primaryDownload,
  usePlatform,
} from "@/lib/use-platform";
import { DownloadSplitButton } from "./download-split-button";
import { HeroTrustLine } from "./hero-trust-line";
import { formatLength, OVERVIEW_LESSON, watchLabel } from "./lesson-data";
import { NoDownloadCard } from "./no-download-card";
import { OlderBuildNote } from "./older-build-note";
import { SendLinkCta } from "./send-link-cta";
import { TourFrame } from "./tour-frame";

// The homepage keeps the demo frame in the first viewport, so this row reserves
// its height: platform detection only runs after hydration and must not shove
// the frame down mid-load. On a phone that's the taller of the server's
// download layout (153px) and the send-link one, which the store button
// stretches to 185px.
const SHELL = "relative flex w-full flex-col items-center gap-4 sm:min-h-[91px]";
const PHONE_MIN_H = "min-h-[153px]";
const PHONE_MIN_H_WITH_STORE = "min-h-[185px]";

const SECONDARY =
  "items-center justify-center gap-2 rounded-full border border-gray-300 px-6 py-[13px] text-[15px] font-medium text-gray-700 transition-colors duration-200 hover:border-gray-400 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300 dark:hover:border-gray-500 dark:hover:text-white";

// From md up the interactive demo already sits under the hero, so the second
// button offers what isn't on screen yet: the full tutorial, played over
// the hero. The lesson's own page is the fallback before hydration and for a
// new tab. Narrower windows play that video in the demo's place.
function TourLink() {
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <a href={DEMO_ANCHOR} className={`inline-flex md:hidden ${SECONDARY}`}>
        <Play className="h-3.5 w-3.5" aria-hidden />
        Watch the demo
      </a>
      <a
        href={lessonPath(OVERVIEW_LESSON.lesson)}
        aria-haspopup="dialog"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          setPlaying(true);
        }}
        className={`group hidden pl-2 md:inline-flex ${SECONDARY}`}
      >
        <TourFrame />
        {watchLabel(OVERVIEW_LESSON.lesson)}
        <span className="font-mono text-[13px] tabular-nums opacity-70">
          {formatLength(OVERVIEW_LESSON.seconds)}
        </span>
      </a>
      <LessonVideoDialog
        lesson={OVERVIEW_LESSON.lesson}
        title={OVERVIEW_LESSON.title}
        open={playing}
        onClose={() => setPlaying(false)}
      />
    </>
  );
}

// Phones and tablets can't install lpm, so they send the link on to a
// computer; pages that pass an App Store source offer the phone companion
// second, from the store that phone uses. offerInHeadline is for heroes whose
// copy already says free, open source and which systems: their trust line
// names the license and the missing account instead, and drops the systems.
export function HeroCta({
  source = "hero",
  secondary,
  appStoreSource,
  offerInHeadline = false,
}: {
  source?: DownloadSource;
  secondary?: ReactNode;
  appStoreSource?: AppStoreSource;
  offerInHeadline?: boolean;
}) {
  const platform = usePlatform();
  const { release } = useRelease();
  const onMobile = isMobilePlatform(platform);
  const shell = `${SHELL} ${appStoreSource ? PHONE_MIN_H_WITH_STORE : PHONE_MIN_H}`;
  const licenseLabel = offerInHeadline ? "MIT, no account" : undefined;
  const trust = (
    <HeroTrustLine entry={null} compactOnPhone licenseLabel={licenseLabel} />
  );

  if (onMobile) {
    return (
      <div className={shell}>
        <SendLinkCta />
        {appStoreSource && <PhoneStoreButton source={appStoreSource} variant="outline" />}
        {trust}
      </div>
    );
  }

  if (platform === "linux-arm") {
    return (
      <div className={shell}>
        <NoDownloadCard />
        {trust}
      </div>
    );
  }

  const primary = primaryDownload(platform);

  return (
    <div className={shell}>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <DownloadSplitButton
          primary={primary}
          detected={isDownloadPlatform(platform) ? platform : null}
          release={release}
          source={source}
          className="px-6 py-2 text-[15px] sm:px-7 sm:text-[16px]"
        />
        {secondary ?? <TourLink />}
      </div>
      <HeroTrustLine
        entry={primary}
        withPlatforms={!offerInHeadline}
        compactOnPhone
        licenseLabel={licenseLabel}
      />
      {/* Only shows once the system is detected, so it hangs below the row
          instead of pushing the demo frame down. */}
      <OlderBuildNote
        entry={primary}
        className="-mt-2 sm:absolute sm:inset-x-0 sm:top-full sm:mt-0"
      />
    </div>
  );
}
