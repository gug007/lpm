"use client";

import { AppStoreButton } from "@/components/app-store-button";
import { GooglePlayButton } from "@/components/google-play-button";
import type { AppStoreSource } from "@/lib/analytics";
import { useIsAndroid } from "@/lib/use-platform";

// The store this phone installs from: Google Play on Android, else the App Store.
export function PhoneStoreButton({
  source,
  variant,
}: {
  source: AppStoreSource;
  variant?: "badge" | "outline";
}) {
  return useIsAndroid() ? (
    <GooglePlayButton source={source} variant={variant} />
  ) : (
    <AppStoreButton source={source} variant={variant} />
  );
}
