"use client";

import type { ReactNode } from "react";
import { useRelease } from "@/components/release-context";
import { downloadProps } from "@/lib/download-props";
import type { DownloadEntry } from "@/lib/downloads";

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
  return (
    <a
      {...downloadProps(entry, release, "downloads")}
      className={className}
    >
      {children}
      <span className="sr-only">, {entry.ariaLabel}</span>
    </a>
  );
}
