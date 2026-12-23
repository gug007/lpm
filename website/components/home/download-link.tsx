"use client";

import type { ReactNode } from "react";
import { trackDownload } from "@/lib/analytics";
import { useRelease } from "@/components/release-context";
import { downloadHref, type DownloadEntry } from "@/lib/downloads";

export function DownloadLink({
  entry,
  className,
  children,
}: {
  entry: DownloadEntry;
  className?: string;
  children: ReactNode;
}) {
  const { release } = useRelease();
  const href = downloadHref(entry, release);
  return (
    <a
      href={href}
      onClick={() =>
        trackDownload({
          source: "downloads",
          platform: entry.platform,
          href,
        })
      }
      className={className}
    >
      {children}
      <span className="sr-only">, {entry.ariaLabel}</span>
    </a>
  );
}
