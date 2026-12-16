import type { ReactNode } from "react";
import {
  DOWNLOAD_ENTRIES,
  GIT_FOR_WINDOWS_URL,
  WINDOWS_CHECKSUM_ID,
  type DownloadPlatform,
} from "@/lib/downloads";
import type { Platform } from "@/lib/use-platform";
import { DownloadLink } from "./download-link";

const LINK =
  "font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white";

function BuildLink({
  platform,
  children,
}: {
  platform: DownloadPlatform;
  children: ReactNode;
}) {
  return (
    <DownloadLink entry={DOWNLOAD_ENTRIES[platform]} className={LINK}>
      {children}
    </DownloadLink>
  );
}

// A Mac build is only ever picked from the chip the browser named, so the
// label says what was found; Safari names none, and that case falls through
// to the generic label.
export function eyebrow(platform: Platform, chip: string | null, onMac: boolean) {
  if (platform === "mac-arm") return `Detected: ${chip ?? "Apple Silicon"}`;
  if (platform === "mac-intel") return "Detected: Intel Mac";
  return `Recommended for this ${onMac ? "Mac" : "PC"}`;
}

// Why this build, and the way out when the guess is wrong. Safari doesn't
// say which chip a Mac has, so that case (and the server render) says so
// instead of claiming a detection.
export function note(platform: Platform): ReactNode {
  switch (platform) {
    case "mac-arm":
      return (
        <>
          Downloading for a Mac with an Intel chip?{" "}
          <BuildLink platform="mac-intel">Get the Intel build</BuildLink>.
        </>
      );
    case "mac-intel":
      return (
        <>
          Downloading for a Mac with an Apple M-series chip?{" "}
          <BuildLink platform="mac-arm">Get the Apple Silicon build</BuildLink>.
        </>
      );
    case "windows-x64":
      return (
        <>
          lpm&apos;s Windows beta isn&apos;t code-signed yet, so Windows asks.{" "}
          <a href={`#${WINDOWS_CHECKSUM_ID}`} className={LINK}>
            Check the file&apos;s SHA-256
          </a>
          . It also needs{" "}
          <a
            href={GIT_FOR_WINDOWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            Git for Windows
          </a>
          .
        </>
      );
    case "linux-deb":
      return "Picked from your browser, for Debian and Ubuntu. Not code-signed yet.";
    case "linux-rpm":
      return "Picked from your browser, for Fedora. Needs glibc 2.35 or newer; not code-signed yet.";
    default:
      return (
        <>
          Your browser doesn&apos;t say which chip this Mac has, and most have
          Apple Silicon. Intel chip?{" "}
          <BuildLink platform="mac-intel">Get the Intel build</BuildLink>. Apple
          menu → About This Mac shows which one yours has.
        </>
      );
  }
}
