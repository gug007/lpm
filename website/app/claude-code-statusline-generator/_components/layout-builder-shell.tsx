"use client";

import { useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import type { Agent } from "./layout-share-hash";
import { LayoutMobilePreviewBar } from "./layout-mobile-preview-bar";
import { LayoutStep } from "./layout-step";
import { prefersReducedMotion } from "./picker-motion";

const PICK_HINT = "Start from a preset, then add, remove and reorder items.";

export function LayoutBuilderShell({
  agent,
  pick,
  style,
  styleHint,
  preview,
  compactPreview,
  actions,
  install,
  installHint,
}: {
  agent: Agent;
  pick: ReactNode;
  style: ReactNode;
  styleHint: ReactNode;
  preview: ReactNode;
  compactPreview: ReactNode;
  actions: ReactNode;
  install: ReactNode;
  installHint: ReactNode;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const installId = `${agent}-step-install`;

  const goToInstall = () => {
    const heading = document.getElementById(installId);
    if (!heading) return;
    heading.scrollIntoView({ behavior: prefersReducedMotion() ? "instant" : "smooth", block: "start" });
    heading.focus({ preventScroll: true });
  };

  return (
    <div>
      <LayoutMobilePreviewBar target={previewRef}>{compactPreview}</LayoutMobilePreviewBar>
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
        <div className="min-w-0 space-y-12">
          <LayoutStep number={1} id={`${agent}-step-pick`} title="Pick what to show" hint={PICK_HINT}>
            {pick}
          </LayoutStep>
          <LayoutStep number={2} id={`${agent}-step-style`} title="Style it" hint={styleHint}>
            {style}
          </LayoutStep>
        </div>
        <div ref={previewRef} className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          {preview}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 lg:justify-between">
            <button
              type="button"
              onClick={goToInstall}
              className="group -ml-1 hidden min-h-9 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 lg:inline-flex dark:text-gray-400 dark:hover:text-white"
            >
              Looks right? Copy &amp; install
              <ArrowDown
                className="h-3.5 w-3.5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-y-0.5"
                aria-hidden
              />
            </button>
            {actions}
          </div>
        </div>
      </div>
      <div className="mt-12 border-t border-gray-200 pt-10 sm:mt-14 sm:pt-12 dark:border-gray-800">
        <LayoutStep number={3} id={installId} title="Copy & install" hint={installHint}>
          {install}
        </LayoutStep>
      </div>
    </div>
  );
}
