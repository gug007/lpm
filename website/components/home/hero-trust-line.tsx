import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { GithubMark } from "@/components/github-mark";
import { useRelease } from "@/components/release-context";
import { trackGithubVisit } from "@/lib/analytics";
import type { DownloadEntry } from "@/lib/downloads";
import { REPO_URL, SECURITY_PATH } from "@/lib/links";
import { DotRow } from "./dot-row";
import { HeroPlatforms } from "./hero-platforms";
import { ReleaseFreshness } from "./release-freshness";

const ITEM =
  "inline-flex min-h-6 items-center gap-1.5 text-gray-500 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-white";
const ICON = "h-3.5 w-3.5 shrink-0";

// What people check before installing, on one readable line. The build being
// offered decides the date and the signing claim: only the Mac builds are
// signed. The other systems only join where the whole line still fits on one
// row.
// compactOnPhone keeps a phone, which can't install anyway, to the one row that
// fits it instead of a stack.
export function HeroTrustLine({
  entry,
  withPlatforms = false,
  compactOnPhone = false,
  licenseLabel,
}: {
  entry: DownloadEntry | null;
  withPlatforms?: boolean;
  compactOnPhone?: boolean;
  licenseLabel?: string;
}) {
  const { release, downloads } = useRelease();
  const os = entry?.os;
  const offered = entry ? release?.builds[entry.platform] : release;
  const updatedAt = offered?.publishedAt;
  const license = (label: string) => (
    <a
      key="license"
      href={REPO_URL}
      target="_blank"
      rel="noopener"
      onClick={() => trackGithubVisit({ source: "hero-license", href: REPO_URL })}
      className={ITEM}
    >
      <GithubMark className={ICON} />
      {label}
    </a>
  );
  const downloadCount = downloads && (
    <span key="downloads">{downloads} downloads</span>
  );
  const full = (
    <DotRow
      stackOnMobile
      items={[
        updatedAt && (
          <ReleaseFreshness
            key="updated"
            publishedAt={updatedAt}
            className={ITEM}
          />
        ),
        license(licenseLabel ?? "Free, open source on GitHub"),
        os && (
          <Link
            key="signing"
            href={SECURITY_PATH}
            prefetch={false}
            className={ITEM}
          >
            {os === "macos" ? (
              <>
                <ShieldCheck className={ICON} aria-hidden />
                Signed and notarized by Apple
              </>
            ) : (
              <>
                <ShieldAlert className={ICON} aria-hidden />
                Beta, not code-signed yet
              </>
            )}
          </Link>
        ),
        downloadCount,
      ]}
      wideTail={
        withPlatforms && os && <HeroPlatforms os={os} className={ITEM} />
      }
    />
  );
  return (
    <p className="text-[13px] text-gray-500 dark:text-gray-400">
      {compactOnPhone ? (
        <>
          <span className="sm:hidden">
            <DotRow
              items={[license(licenseLabel ?? "Free, open source"), downloadCount]}
            />
          </span>
          <span className="hidden sm:block">{full}</span>
        </>
      ) : (
        full
      )}
    </p>
  );
}
