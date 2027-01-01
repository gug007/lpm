"use client";

import { Play } from "lucide-react";
import { PhoneStoreButton } from "@/components/phone-store-button";
import { useIsAndroid } from "@/lib/use-platform";

// On a phone the store button follows the one-line pitch, so a visitor can
// install from the first screen. The server renders the App Store badge, which
// is the size of Google Play's, so swapping it on Android moves nothing below.
export default function PhoneStoreCta() {
  const android = useIsAndroid();
  return (
    <div className="mt-6 flex flex-col items-center gap-3 sm:hidden">
      <PhoneStoreButton source="mobile-hero-phone" />
      <p className="text-[13px] text-gray-500 dark:text-gray-400">
        {android ? "Free for Android 8 or later." : "Free for iPhone and iPad."}{" "}
        Pairs with lpm on your computer.
      </p>
      <p className="mt-0.5 flex max-w-80 gap-2 rounded-[14px] bg-gray-100 px-3.5 py-2.5 text-left text-[13.5px] leading-normal text-gray-700 dark:bg-white/[0.06] dark:text-gray-300">
        <Play className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold text-gray-900 dark:text-white">
            No computer nearby?
          </strong>{" "}
          The app has a demo with sample projects.
        </span>
      </p>
    </div>
  );
}
