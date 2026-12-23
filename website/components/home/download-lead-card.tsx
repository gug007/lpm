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
import { isDownloadPlatform, useMacChip, type Platform } from "@/lib/use-platform";
import { BetaTag } from "./beta-tag";
import { DownloadLink } from "./download-link";
import { eyebrow, note } from "./download-note";
import { OlderBuildNote } from "./older-build-note";
import { OsIcon } from "./os-icon";
import { SignedNote } from "./signed-note";

type Props = {
  entry: DownloadEntry;
  platform: Platform;
  release: ReleaseSummary | null;
};

// The build for the system the browser named, leading the row: what was
// found, its size and version, the one button that matters and the way out
// when the guess is wrong. The emerald dot only stands for a real detection.
export function DownloadLeadCard({ entry, platform, release }: Props) {
  const chip = useMacChip();
  const detected = isDownloadPlatform(platform);

  return (
    <div className="flex min-w-0 flex-col rounded-[1.375rem] border-2 border-gray-900 bg-white p-5 text-left shadow-[0_24px_50px_-30px_rgba(0,0,0,0.4)] sm:p-6 dark:border-white/80 dark:bg-[#111] dark:shadow-none">
      <div className="flex items-center justify-between gap-3">
        <OsIcon os={entry.os} className="h-7 w-7 text-gray-900 dark:text-white" />
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${
            detected
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400"
              : "bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300"
          }`}
        >
          {detected && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          {eyebrow(platform, chip, entry.os === "macos")}
        </span>
      </div>
      <h3 className="mt-4 flex flex-wrap items-center gap-x-2 text-xl font-bold tracking-tight text-gray-900 dark:text-white">
        {OS_NAMES[entry.os]} · {entry.choiceLabel}
        {isBetaOs(entry.os) && <BetaTag className="border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400" />}
      </h3>
      <p className="mt-1 text-[13px] tabular-nums text-gray-500 dark:text-gray-400">
        {downloadDetails(entry, release, osRequirements(entry.os))}
      </p>
      <SignedNote os={entry.os} className="mt-1 text-gray-600 dark:text-gray-300" />
      <OlderBuildNote entry={entry} className="mt-1" />
      <DownloadLink
        entry={entry}
        className="group mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-gray-900 px-5 py-3.5 text-[16px] font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 dark:focus-visible:ring-white dark:focus-visible:ring-offset-gray-950"
      >
        <ArrowDown
          className="h-4 w-4 transition-transform duration-300 ease-out group-hover:translate-y-0.5"
          aria-hidden
        />
        Download {fileType(entry)}
      </DownloadLink>
      <p className="mt-3 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">{note(platform)}</p>
    </div>
  );
}
