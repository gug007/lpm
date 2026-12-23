"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Monitor,
  Package,
  Server,
  Smartphone,
  Star,
} from "lucide-react";
import { trackGithubVisit } from "@/lib/analytics";
import { PHONE_APP_LABEL } from "@/lib/app-facts";
import {
  DOWNLOAD_ENTRIES,
  DOWNLOAD_OS_ORDER,
  type DesktopOs,
  type DownloadEntry,
  type ReleaseSummary,
} from "@/lib/downloads";
import {
  LINUX_HOST_PATH,
  MOBILE_PATH,
  RELEASES_URL,
  REPO_URL,
} from "@/lib/links";
import {
  detectedOs,
  isDownloadPlatform,
  usePlatform,
  type Platform,
} from "@/lib/use-platform";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import {
  clearRequestedDownloadOs,
  downloadOsAnchor,
  useRequestedDownloadOs,
} from "./download-os-hash";
import { DownloadLeadCard } from "./download-lead-card";
import { DownloadOsTabs } from "./download-os-tabs";
import { DownloadSideCard } from "./download-side-card";
import { DownloadTable } from "./download-table";
import { SendLinkButton } from "./send-link-button";
import { SmartScreenSteps } from "./smartscreen-steps";

const BUILD_COUNT = Object.keys(DOWNLOAD_ENTRIES).length;

// The server render and a Mac whose chip the browser won't name both get the
// Apple Silicon build; ARM Linux has none to recommend.
function recommendedEntry(platform: Platform): DownloadEntry | null {
  if (isDownloadPlatform(platform)) return DOWNLOAD_ENTRIES[platform];
  return platform === "linux-arm" ? null : DOWNLOAD_ENTRIES["mac-arm"];
}

export function Downloads({
  release,
  children,
}: {
  release: ReleaseSummary | null;
  children?: ReactNode;
}) {
  const platform = usePlatform();
  const isUnavailable = platform === "ipad" || platform === "unsupported";
  const requested = useRequestedDownloadOs();
  const reducedMotion = useReducedMotion();
  const [picked, setPicked] = useState<DesktopOs | null>(null);
  const [showAll, setShowAll] = useState(false);
  const tableId = useId();
  const recommended = recommendedEntry(platform);
  const expanded = showAll || requested !== null || recommended === null;
  const phoneOs = requested ?? picked ?? detectedOs(platform) ?? "macos";

  useEffect(() => {
    if (!requested) return;
    document.getElementById(downloadOsAnchor(requested))?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [requested, reducedMotion]);

  return (
    <section
      id="download"
      className="scroll-mt-20 pt-14 pb-20 sm:pt-16 sm:pb-24 border-t border-gray-200 dark:border-gray-800 text-center"
    >
      <div className="max-w-5xl mx-auto px-6">
        <div className="flex flex-col items-center gap-3 mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 tracking-wide uppercase">
            <Package className="w-3 h-3" />
            Latest Release
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Get lpm
          </h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Free and open source, for macOS, Windows and Linux (x86-64).
          </p>
        </div>
        {isUnavailable ? (
          <div
            className="mx-auto max-w-xl rounded-2xl border border-gray-200 bg-gray-50 px-6 py-6 dark:border-gray-800 dark:bg-white/[0.025]"
          >
            <Monitor className="mx-auto h-8 w-8 text-gray-500 dark:text-gray-400" aria-hidden />
            <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-gray-200">
              Get the lpm desktop app on your computer
            </p>
            <div className="mt-3">
              <Link
                href={MOBILE_PATH}
                prefetch={false}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 dark:text-gray-200 dark:decoration-gray-600 dark:hover:text-white"
              >
                Meanwhile — get the phone app
                <ArrowRight className="w-3.5 h-3.5" aria-hidden />
              </Link>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              Open lpm.cx on your Mac or PC to choose the correct installer.
            </p>
            <div className="mt-4">
              <SendLinkButton />
            </div>
          </div>
        ) : (
          <div>
            {/* Your system leads; the other two sit beside it with a button
                per build. Without a build to recommend, all three sit even. */}
            {!recommended && (
              <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
                There&apos;s no ARM build for Linux yet. The packages below are
                for 64-bit x86 (amd64) computers.
              </p>
            )}
            <div
              className={`grid gap-3.5 ${
                recommended
                  ? "md:grid-cols-2 md:max-lg:*:first:col-span-full lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]"
                  : "md:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {recommended && (
                <DownloadLeadCard
                  entry={recommended}
                  platform={platform}
                  release={release}
                />
              )}
              {DOWNLOAD_OS_ORDER.filter((os) => os !== recommended?.os).map(
                (os) => (
                  <DownloadSideCard key={os} os={os} />
                ),
              )}
            </div>
            {platform === "windows-x64" && (
              <SmartScreenSteps className="mt-3.5 rounded-[1.375rem] border border-gray-200 p-5 text-left sm:p-6 dark:border-gray-800" />
            )}
            {recommended && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={tableId}
                onClick={() => {
                  clearRequestedDownloadOs();
                  setShowAll(!expanded);
                }}
                className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
              >
                {expanded
                  ? "Hide the full list"
                  : `All ${BUILD_COUNT} builds with sizes and requirements`}
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
            )}
            <div
              id={tableId}
              hidden={!expanded}
              className="mx-auto mt-4 max-w-3xl"
            >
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
          </div>
        )}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-x-6 text-sm">
          <a
            href={RELEASES_URL}
            onClick={() =>
              trackGithubVisit({
                source: "downloads-releases",
                href: RELEASES_URL,
              })
            }
            className="inline-flex min-h-11 items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            View all downloads
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener"
            onClick={() =>
              trackGithubVisit({ source: "downloads-star", href: REPO_URL })
            }
            className="group inline-flex min-h-11 items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            <Star
              className="w-3.5 h-3.5 transition-colors group-hover:fill-amber-400 group-hover:text-amber-400"
              aria-hidden
            />
            Star on GitHub
          </a>
          <Link
            href={LINUX_HOST_PATH}
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            <Server className="w-3.5 h-3.5" aria-hidden />
            Linux server host
          </Link>
          {!isUnavailable && (
            <Link
              href={MOBILE_PATH}
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden />
              {PHONE_APP_LABEL}
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
