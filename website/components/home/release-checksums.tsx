import { ArrowUpRight } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { formatSize, WINDOWS_CHECKSUM_ID } from "@/lib/downloads";
import type { ReleaseVerification } from "@/lib/release-verification";
import { ChecksumCommands } from "./checksum-commands";
import { SafetyDisclosure } from "./safety-disclosure";
import { TrackedAssetLink } from "./tracked-asset-link";

function formatDate(value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function ReleaseChecksums({
  release,
}: {
  release: ReleaseVerification;
}) {
  const publishedAt = formatDate(release.publishedAt);
  const hasUnsigned = release.assets.some((asset) => asset.os !== "macos");

  return (
    <SafetyDisclosure
      title={`SHA-256 checksums for ${release.tag}`}
      meta={publishedAt ? <span className="hidden sm:inline">{publishedAt}</span> : null}
    >
      <p>
        Compare after downloading.
        {hasUnsigned &&
          " Only the macOS builds are signed, so for the Windows and Linux beta the checksum is the integrity check."}{" "}
        <a
          href={release.releaseUrl}
          className="inline-flex items-center gap-0.5 font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white transition-colors"
        >
          View release
          <ArrowUpRight className="h-3 w-3" aria-hidden />
        </a>
      </p>
      <ChecksumCommands
        builds={release.assets.map(({ os, platform, filename }) => ({
          os,
          platform,
          filename,
        }))}
      />
      <dl className="mt-3 grid gap-2">
        {release.assets.map((asset) => (
          <div
            key={asset.filename}
            id={asset.os === "windows" ? WINDOWS_CHECKSUM_ID : undefined}
            className="scroll-mt-72 rounded-lg target:ring-2 target:ring-gray-900 dark:target:ring-white border border-gray-200 dark:border-gray-800 bg-white/70 dark:bg-black/20 px-3 py-2"
          >
            <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
              <TrackedAssetLink
                href={asset.downloadUrl}
                platform={asset.platform}
                className="font-semibold text-gray-800 hover:text-black dark:text-gray-200 dark:hover:text-white transition-colors"
              >
                {asset.label} ({asset.architecture})
              </TrackedAssetLink>
              <span className="text-[11px]">
                {asset.tag !== release.tag && `${asset.tag} · `}
                {formatSize(asset.size)}
              </span>
            </dt>
            <dd className="mt-0.5 flex items-center justify-between gap-3">
              <span data-copy-text className="min-w-0 break-all font-mono text-xs leading-snug">
                {asset.sha256}
              </span>
              <CopyButton
                text={asset.sha256}
                label={`Copy the ${asset.label} checksum`}
              />
            </dd>
          </div>
        ))}
      </dl>
    </SafetyDisclosure>
  );
}
