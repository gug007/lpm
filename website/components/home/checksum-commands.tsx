"use client";

import { CopyButton } from "@/components/copy-button";
import { CHECKSUM_COMMANDS } from "@/lib/downloads";
import type { ReleaseVerificationAsset } from "@/lib/release-verification";
import { usePlatform } from "@/lib/use-platform";

type Build = Pick<ReleaseVerificationAsset, "os" | "platform" | "filename">;

// One command per system, naming the visitor's own build where it is known, so
// it runs as copied in the folder that holds the download.
export function ChecksumCommands({ builds }: { builds: Build[] }) {
  const platform = usePlatform();
  return (
    <ul className="mt-2 grid gap-1.5">
      {CHECKSUM_COMMANDS.map(({ os, label, command }) => {
        const own = builds.filter((build) => build.os === os);
        const build = own.find((b) => b.platform === platform) ?? own[0];
        if (!build) return null;
        const line = command(build.filename);
        return (
          <li key={os} className="flex items-center gap-2">
            <span className="min-w-0">
              {label}:{" "}
              <code className="break-words font-mono text-[11px]">{line}</code>
            </span>
            <CopyButton
              text={line}
              label={`Copy the ${label} checksum command`}
              className="max-sm:ml-auto"
            />
          </li>
        );
      })}
    </ul>
  );
}
