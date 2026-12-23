"use client";

import { ArrowDown } from "lucide-react";
import {
  downloadDetails,
  fileType,
  isBetaOs,
  OS_NAMES,
  osRequirements,
  type DownloadEntry,
  type ReleaseSummary,
} from "@/lib/downloads";
import { useMacChip, type Platform } from "@/lib/use-platform";
import { BetaTag } from "./beta-tag";
import { DownloadLink } from "./download-link";
import { eyebrow, note } from "./download-note";
import { OlderBuildNote } from "./older-build-note";
import { OsIcon } from "./os-icon";
import { OtherDownloads } from "./other-downloads";
import { SignedNote } from "./signed-note";
import { SmartScreenSteps } from "./smartscreen-steps";

type Props = {
  entry: DownloadEntry;
  platform: Platform;
  release: ReleaseSummary | null;
  // Off where the full table already stands below.
  listOthers?: boolean;
};

export function RecommendedDownload({
  entry,
  platform,
  release,
  listOthers = true,
}: Props) {
  const chip = useMacChip();

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-sm dark:border-gray-800 dark:bg-[#111] dark:shadow-none">
      <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
        <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-900 sm:flex dark:bg-white/[0.06] dark:text-white">
          <OsIcon os={entry.os} className="-mt-0.5 h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            {eyebrow(platform, chip, entry.os === "macos")}
          </p>
          <h3 className="mt-1 flex flex-wrap items-center gap-x-2 text-lg font-bold tracking-tight text-gray-900 dark:text-white">
            {OS_NAMES[entry.os]} · {entry.choiceLabel}
            {isBetaOs(entry.os) && (
              <BetaTag className="border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400" />
            )}
          </h3>
          <p className="mt-0.5 text-[13px] tabular-nums text-gray-500 dark:text-gray-400">
            {downloadDetails(entry, release, osRequirements(entry.os))}
          </p>
          <SignedNote
            os={entry.os}
            className="mt-0.5 text-gray-500 dark:text-gray-400"
          />
          <OlderBuildNote entry={entry} className="mt-1" />
        </div>
        <DownloadLink
          entry={entry}
          className="group inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gray-900 px-5 py-2.5 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 dark:focus-visible:ring-white dark:focus-visible:ring-offset-gray-950"
        >
          <ArrowDown
            className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-y-0.5"
            aria-hidden
          />
          Download {fileType(entry)}
        </DownloadLink>
      </div>
      {platform === "windows-x64" && (
        <SmartScreenSteps className="border-t border-gray-100 px-5 py-5 sm:px-6 dark:border-white/[0.06]" />
      )}
      <p className="border-t border-gray-100 px-5 py-3 text-[13px] leading-relaxed text-gray-500 sm:px-6 dark:border-white/[0.06] dark:text-gray-400">
        {note(platform)}
      </p>
      {listOthers && <OtherDownloads except={entry.platform} />}
    </div>
  );
}
