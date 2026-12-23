"use client";

import { ArrowDown } from "lucide-react";
import { useRelease } from "@/components/release-context";
import {
  DOWNLOADS_BY_OS,
  isBetaOs,
  olderBuild,
  OS_NAMES,
  osRequirements,
  shortChoiceLabel,
  type DesktopOs,
} from "@/lib/downloads";
import { BetaTag } from "./beta-tag";
import { DownloadLink } from "./download-link";
import { OlderBuildNote } from "./older-build-note";
import { OsIcon } from "./os-icon";
import { SignedNote } from "./signed-note";

const FILE =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[0.625rem] border border-gray-300 px-3 py-2 text-[13px] font-semibold text-gray-900 transition-colors hover:border-gray-500 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-100 dark:hover:border-gray-500 dark:hover:bg-white/[0.04]";

// A system the visitor isn't on, beside the one that leads: what it runs on
// and a button per build it has.
export function DownloadSideCard({ os }: { os: DesktopOs }) {
  const { release } = useRelease();
  const behind = DOWNLOADS_BY_OS[os].find((entry) => olderBuild(entry, release));
  const older = behind && olderBuild(behind, release);
  return (
    <div className="flex min-w-0 flex-col rounded-[1.375rem] border border-gray-200 bg-white p-5 text-left sm:p-6 dark:border-gray-800 dark:bg-[#111]">
      <OsIcon os={os} className="h-6 w-6 text-gray-800 dark:text-gray-200" />
      <h3 className="mt-4 flex items-center gap-2 text-lg font-bold tracking-tight text-gray-900 dark:text-white">
        {OS_NAMES[os]}
        {isBetaOs(os) && <BetaTag className="border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400" />}
      </h3>
      <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">
        {osRequirements(os)}
        {older && ` · v${older.version}`}
      </p>
      <SignedNote os={os} className="mt-1 text-gray-600 dark:text-gray-300" />
      <OlderBuildNote entry={behind} className="mt-1" />
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        {DOWNLOADS_BY_OS[os].map((entry) => (
          <DownloadLink key={entry.platform} entry={entry} className={FILE}>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            {shortChoiceLabel(entry)}
          </DownloadLink>
        ))}
      </div>
    </div>
  );
}
