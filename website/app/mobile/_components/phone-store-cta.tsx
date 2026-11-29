"use client";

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
    </div>
  );
}
