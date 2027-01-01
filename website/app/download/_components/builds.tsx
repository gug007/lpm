"use client";

import { useState } from "react";
import { DownloadOsTabs } from "@/components/home/download-os-tabs";
import {
  clearRequestedDownloadOs,
  useRequestedDownloadOs,
} from "@/components/home/download-os-hash";
import { DownloadTable } from "@/components/home/download-table";
import { RecommendedDownload } from "@/components/home/recommended-download";
import { SendLinkCta } from "@/components/home/send-link-cta";
import { PhoneStoreButton } from "@/components/phone-store-button";
import {
  DOWNLOAD_ENTRIES,
  type DesktopOs,
  type ReleaseSummary,
} from "@/lib/downloads";
import {
  detectedOs,
  isDownloadPlatform,
  isMobilePlatform,
  primaryDownload,
  usePlatform,
} from "@/lib/use-platform";

const BUILD_COUNT = Object.keys(DOWNLOAD_ENTRIES).length;

// The build for this computer, then every build. A phone can't install any of
// them, so it gets the link to send on, and the list to read.
export function Builds({ release }: { release: ReleaseSummary | null }) {
  const platform = usePlatform();
  const requested = useRequestedDownloadOs();
  const [picked, setPicked] = useState<DesktopOs | null>(null);
  const phoneOs = requested ?? picked ?? detectedOs(platform) ?? "macos";

  return (
    <div>
      {isMobilePlatform(platform) ? (
        <>
          <SendLinkCta />
          <div className="mt-7 flex flex-col items-center gap-2.5">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">
              Already have lpm on your computer?
            </p>
            <PhoneStoreButton source="download" variant="outline" />
          </div>
        </>
      ) : platform === "linux-arm" ? (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400">
          There&apos;s no ARM build for Linux yet. The packages below are for
          64-bit x86 (amd64) computers.
        </p>
      ) : (
        <RecommendedDownload
          entry={primaryDownload(platform)}
          platform={platform}
          release={release}
          listOthers={false}
        />
      )}

      <h2 className="mb-4 mt-12 text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100">
        All {BUILD_COUNT} builds
      </h2>
      <DownloadOsTabs
        value={phoneOs}
        onChange={(os) => {
          clearRequestedDownloadOs();
          setPicked(os);
        }}
      />
      <DownloadTable
        recommended={isDownloadPlatform(platform) ? platform : null}
        release={release}
        phoneOs={phoneOs}
        detected={detectedOs(platform)}
      />
    </div>
  );
}
