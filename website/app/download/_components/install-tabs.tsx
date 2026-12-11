"use client";

import { useId, useState } from "react";
import { DownloadOsTabs } from "@/components/home/download-os-tabs";
import { InstallStepsList } from "@/components/install-steps-list";
import { CODE, P } from "@/components/prose";
import {
  DOWNLOAD_ENTRIES,
  DOWNLOAD_OS_ORDER,
  DOWNLOADS_BY_OS,
  type DesktopOs,
  type DownloadPlatform,
} from "@/lib/downloads";
import { installSteps } from "@/lib/install-steps";
import { detectedOs, usePlatform } from "@/lib/use-platform";

const TITLES: Partial<Record<DownloadPlatform, string>> = {
  "linux-deb": "Debian and Ubuntu (.deb)",
  "linux-rpm": "Fedora and other rpm systems (.rpm)",
  "linux-appimage": "Any distribution (AppImage)",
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
      <DownloadOsTabs
        value={shown}
        onChange={setPicked}
        className="mx-auto mb-6 max-w-sm"
        panelId={(os) => `${id}-${os}`}
      />

      {DOWNLOAD_OS_ORDER.map((os) => (
        <div
          key={os}
          id={`${id}-${os}`}
          hidden={os !== shown}
          className="space-y-6 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-[#111]"
        >
          {entriesFor(os).map((entry) => (
            <div key={entry.platform} className="min-w-0">
              {TITLES[entry.platform] && (
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {TITLES[entry.platform]}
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
