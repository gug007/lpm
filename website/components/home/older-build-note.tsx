"use client";

import { useRelease } from "@/components/release-context";
import { OS_NAMES, olderBuild, type DownloadEntry } from "@/lib/downloads";

// Why the version offered isn't the one the site calls the latest.
export function OlderBuildNote({
  entry,
  className = "",
}: {
  entry: DownloadEntry | undefined;
  className?: string;
}) {
  const { release } = useRelease();
  if (!release || !entry || !olderBuild(entry, release)) return null;
  return (
    <p className={`text-[13px] text-gray-500 dark:text-gray-400 ${className}`}>
      v{release.version} isn&rsquo;t ready for {OS_NAMES[entry.os]} yet. This is
      the newest build that is.
    </p>
  );
}
