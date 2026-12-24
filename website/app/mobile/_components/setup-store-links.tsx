"use client";

import { AppStoreButton } from "@/components/app-store-button";
import { GooglePlayButton } from "@/components/google-play-button";
import { PhoneStoreButton } from "@/components/phone-store-button";
import { StoreScan } from "@/components/store-scan";
import { trackAppStoreVisit, trackPlayStoreVisit } from "@/lib/analytics";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/links";
import { useIsAndroid } from "@/lib/use-platform";

const APP_STORE = {
  question: "On iPhone or iPad?",
  label: "Get it on the App Store",
  href: APP_STORE_URL,
  track: trackAppStoreVisit,
};
const PLAY_STORE = {
  question: "On Android?",
  label: "Get it on Google Play",
  href: PLAY_STORE_URL,
  track: trackPlayStoreVisit,
};

// A phone gets its own store as the button and the other as a line of text. A
// wider screen can't tell which phone it is for, so it shows both and a code.
export default function SetupStoreLinks() {
  const other = useIsAndroid() ? APP_STORE : PLAY_STORE;
  return (
    <>
      <div className="sm:hidden">
        <PhoneStoreButton source="mobile-hero" />
        <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
          {other.question}{" "}
          <a
            href={other.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => other.track("mobile-hero")}
            className="inline-flex min-h-11 items-center font-semibold text-gray-900 underline decoration-gray-300 underline-offset-4 dark:text-white dark:decoration-gray-600"
          >
            {other.label}
          </a>
        </p>
      </div>
      <div className="hidden flex-col items-start gap-3 sm:flex">
        <AppStoreButton source="mobile-hero" />
        <GooglePlayButton source="mobile-hero" />
        <StoreScan />
      </div>
    </>
  );
}
