"use client";

import { useId, useState } from "react";
import { OsIcon } from "@/components/home/os-icon";
import { InstallStepsList } from "@/components/install-steps-list";
import { CODE, P } from "@/components/prose";
import {
  DOWNLOAD_ENTRIES,
  DOWNLOAD_OS_ORDER,
  DOWNLOADS_BY_OS,
  OS_NAMES,
  type DesktopOs,
} from "@/lib/downloads";
import { installSteps } from "@/lib/install-steps";
import { detectedOs, usePlatform } from "@/lib/use-platform";

const TITLES: Partial<Record<DesktopOs, Record<string, string>>> = {
  linux: {
    "linux-deb": "Debian and Ubuntu (.deb)",
    "linux-rpm": "Fedora and other rpm systems (.rpm)",
    "linux-appimage": "Any distribution (AppImage)",
  },
};

// Both Mac builds install the same way, so the steps show once.
const entriesFor = (os: DesktopOs) =>
  os === "macos" ? [DOWNLOAD_ENTRIES["mac-arm"]] : DOWNLOADS_BY_OS[os];

export function InstallTabs() {
  const id = useId();
  const platform = usePlatform();
  const [picked, setPicked] = useState<DesktopOs | null>(null);
  const shown = picked ?? detectedOs(platform) ?? "macos";

  return (
    <div>
      <div
        role="group"
        aria-label="Choose a system"
        className="mx-auto mb-6 grid max-w-sm grid-cols-3 gap-1 rounded-full bg-gray-100 p-1 dark:bg-white/[0.06]"
      >
        {DOWNLOAD_OS_ORDER.map((os) => (
          <button
            key={os}
            type="button"
            aria-pressed={os === shown}
            aria-controls={`${id}-${os}`}
            onClick={() => setPicked(os)}
            className={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full text-[13.5px] transition-colors ${
              os === shown
                ? "bg-white font-semibold text-gray-900 shadow-sm dark:bg-white/[0.12] dark:text-white"
                : "font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
            }`}
          >
            <OsIcon os={os} className="-mt-0.5 h-3.5 w-3.5" />
            {OS_NAMES[os]}
          </button>
        ))}
      </div>

      {DOWNLOAD_OS_ORDER.map((os) => (
        <div
          key={os}
          id={`${id}-${os}`}
          hidden={os !== shown}
          className="space-y-6 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-[#111]"
        >
          {entriesFor(os).map((entry) => (
            <div key={entry.platform} className="min-w-0">
              {TITLES[os] && (
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {TITLES[os][entry.platform]}
                </h3>
              )}
              <InstallStepsList steps={installSteps(entry)} />
            </div>
          ))}
          {os === "macos" && (
            <p className={P}>
              On an Intel Mac the file is{" "}
              <code className={CODE}>
                {DOWNLOAD_ENTRIES["mac-intel"].filename}
              </code>
              .
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
