"use client";

import type { CSSProperties, ReactNode } from "react";
import { useRelease } from "@/components/release-context";
import { trackGithubVisit } from "@/lib/analytics";
import {
  DESKTOP_SYSTEMS,
  downloadVersion,
  formatSize,
  OS_NAMES,
  shortChoiceLabel,
} from "@/lib/downloads";
import { REPO_URL } from "@/lib/links";
import { offeredDownload, usePlatform } from "@/lib/use-platform";

// The paper stays paper in dark mode, only dimmed, so the slip still reads as
// one; its torn edge is the same colour cut into teeth.
const PAPER = "[--paper:#fffdf7] dark:[--paper:#e4e0d4]";
const TORN: CSSProperties = {
  background:
    "linear-gradient(135deg, var(--paper) 6px, transparent 0) 0 0 / 12px 12px repeat-x, linear-gradient(225deg, var(--paper) 6px, transparent 0) 0 0 / 12px 12px repeat-x",
};
const RULE = "my-2 border-t border-dashed border-[#d1d5db] dark:border-[#b5b0a2]";
const ROW = "flex justify-between gap-4 text-[12.5px] leading-7";

type Line = { label: string; value: ReactNode };

// What the download costs and what comes with it, for the build the button
// beside it hands over. Size and signing belong to one build, so a phone,
// which gets no build, sees only what is true of all of them.
export function CtaReceipt() {
  const build = offeredDownload(usePlatform());
  const { release } = useRelease();
  const size = build ? release?.sizes[build.platform] : undefined;

  const version = build ? downloadVersion(build, release) : release?.version;

  const subtitle = [
    version && `v${version}`,
    build ? `${OS_NAMES[build.os]} · ${shortChoiceLabel(build)}` : DESKTOP_SYSTEMS,
  ]
    .filter(Boolean)
    .join(" · ");

  const lines: Line[] = [
    ...(size !== undefined ? [{ label: "Download", value: formatSize(size) }] : []),
    { label: "License", value: "MIT" },
    { label: "Account", value: "None" },
    { label: "Subscription", value: "None" },
    {
      label: "Source",
      value: (
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener"
          onClick={() => trackGithubVisit({ source: "cta-receipt", href: REPO_URL })}
          className="underline decoration-[#d1d5db] underline-offset-4 hover:decoration-current"
        >
          Open, on GitHub
        </a>
      ),
    },
    ...(build
      ? [
          build.os === "macos"
            ? { label: "Signed and notarized", value: "Apple ✓" }
            : { label: "Code signing", value: "Not yet, beta" },
        ]
      : []),
  ];

  return (
    <div
      className={`${PAPER} w-full max-w-[330px] shrink-0 font-mono text-[#111827] drop-shadow-[0_18px_30px_rgba(0,0,0,0.14)] dark:drop-shadow-[0_18px_30px_rgba(0,0,0,0.6)] lg:w-[330px]`}
    >
      <div className="rounded-t-md bg-[var(--paper)] px-6 pt-5 pb-4 text-left">
        <p className="text-center text-[13px] font-medium tracking-[0.14em]">
          lpm · RECEIPT
        </p>
        <p className="mt-0.5 text-center text-[11px] text-[#6b7280]">{subtitle}</p>
        <div className={`${RULE} mt-3`} />
        <dl>
          {lines.map(({ label, value }) => (
            <div key={label} className={ROW}>
              <dt className="text-[#6b7280]">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <div className={RULE} />
        <p className={`${ROW} text-[15px] font-semibold`}>
          <span>TOTAL</span>
          <span>$0.00</span>
        </p>
      </div>
      <div aria-hidden="true" className="h-2" style={TORN} />
    </div>
  );
}
