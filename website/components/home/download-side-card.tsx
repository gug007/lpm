"use client";

import { ArrowDown } from "lucide-react";
import { useRelease } from "@/components/release-context";
import {
  DOWNLOADS_BY_OS,
  formatSize,
  GIT_FOR_WINDOWS_URL,
  isBetaOs,
  olderBuild,
  OS_NAMES,
  osRequirements,
  type DesktopOs,
  type DownloadPlatform,
} from "@/lib/downloads";
import { BetaTag } from "./beta-tag";
import { DownloadLink } from "./download-link";
import { OlderBuildNote } from "./older-build-note";
import { OsIcon } from "./os-icon";
import { SignedNote } from "./signed-note";

// Shorter than the full table's wording, to fit on one line beside the size.
const WHO: Partial<Record<DownloadPlatform, string>> = {
  "linux-deb": "Debian, Ubuntu",
  "linux-rpm": "glibc 2.35 or newer",
};

// A system the visitor isn't on, beside the one that leads: what it runs on,
// then a row per build with who it's for and its size.
export function DownloadSideCard({ os }: { os: DesktopOs }) {
  const { release } = useRelease();
  const behind = DOWNLOADS_BY_OS[os].find((entry) => olderBuild(entry, release));
  return (
    <div className="flex min-w-0 flex-col rounded-[1.375rem] border border-gray-200 bg-white p-5 text-left sm:p-6 dark:border-gray-800 dark:bg-[#111]">
      <OsIcon os={os} className="h-6 w-6 text-gray-800 dark:text-gray-200" />
      <h3 className="mt-4 flex items-center gap-2 text-lg font-bold tracking-tight text-gray-900 dark:text-white">
        {OS_NAMES[os]}
        {isBetaOs(os) && <BetaTag className="border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400" />}
      </h3>
      <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">{osRequirements(os)}</p>
      <SignedNote os={os} className="mt-1 text-gray-600 dark:text-gray-300" />
      <OlderBuildNote entry={behind} className="mt-1" />
      <ul className="mt-5">
        {DOWNLOADS_BY_OS[os].map((entry) => {
          const size = release?.builds[entry.platform]?.size;
          const older = olderBuild(entry, release);
          return (
            <li key={entry.platform} className="border-t border-gray-100 dark:border-white/[0.07]">
              <DownloadLink entry={entry} className="group flex items-center gap-2.5 py-3">
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="block text-[14.5px] font-semibold text-gray-900 dark:text-gray-100">
                    {entry.choiceLabel}
                  </span>
                  <span className="block text-[13px] text-gray-500 dark:text-gray-400">
                    {WHO[entry.platform] ?? entry.choiceDescription}
                    {older && ` ·\u00a0v${older.version}`}
                  </span>
                </span>
                {size !== undefined && (
                  <span className="shrink-0 text-[13px] tabular-nums text-gray-600 dark:text-gray-300">
                    {formatSize(size)}
                  </span>
                )}
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-[0.625rem] border border-gray-300 text-gray-900 transition-colors group-hover:border-gray-500 group-hover:bg-gray-50 dark:border-gray-700 dark:text-gray-100 dark:group-hover:border-gray-500 dark:group-hover:bg-white/[0.04]">
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </span>
              </DownloadLink>
            </li>
          );
        })}
      </ul>
      {os === "windows" && (
        <p className="border-t border-gray-100 pt-3 text-[13px] leading-relaxed text-gray-600 dark:border-white/[0.07] dark:text-gray-300">
          Needs{" "}
          <a
            href={GIT_FOR_WINDOWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 dark:text-gray-200 dark:decoration-gray-600 dark:hover:text-white"
          >
            Git for Windows
          </a>
          , for the shell its terminals run.
        </p>
      )}
    </div>
  );
}
