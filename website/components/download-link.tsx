"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { DOWNLOAD_PATH } from "@/lib/links";

type Props = {
  className?: string;
  children: ReactNode;
};

// Most pages end in their own download section, so a plain link would send a
// reader who is already on the right page away from it. The href leads to the
// download page, for no JS and for the few pages that have no section of their
// own (docs, legal); the click handler keeps the reader in place whenever the
// section is actually on the page.
export function DownloadLink({ className, children }: Props) {
  const keepReaderOnPage = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const section = document.getElementById("download");
    if (!section) return;

    event.preventDefault();
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    section.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
    window.history.replaceState(null, "", "#download");
  };

  return (
    <Link
      href={DOWNLOAD_PATH}
      prefetch={false}
      className={className}
      onClick={keepReaderOnPage}
    >
      {children}
    </Link>
  );
}
