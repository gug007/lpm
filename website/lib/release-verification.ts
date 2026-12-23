import "server-only";
import {
  assetNames,
  DOWNLOAD_ENTRIES,
  type DesktopOs,
  type DownloadPlatform,
  type ReleaseSummary,
} from "./downloads";
import { REPO_API_URL } from "./links";

// Far enough back to reach the last release that has every build.
const RELEASES_API = `${REPO_API_URL}/releases?per_page=20`;

type ExpectedAsset = {
  platform: DownloadPlatform;
  label: string;
  architecture: string;
};

const EXPECTED_ASSETS: ExpectedAsset[] = [
  { platform: "mac-arm", label: "macOS Apple Silicon", architecture: "arm64" },
  { platform: "mac-intel", label: "macOS Intel", architecture: "x86_64" },
  { platform: "windows-x64", label: "Windows installer", architecture: "x64" },
  { platform: "linux-deb", label: "Linux .deb", architecture: "amd64" },
  { platform: "linux-rpm", label: "Linux .rpm", architecture: "amd64" },
  { platform: "linux-appimage", label: "Linux AppImage", architecture: "amd64" },
];

type RawAsset = {
  name: string;
  digest: string | null;
  size: number;
  browser_download_url: string;
};

type RawRelease = {
  tag_name: string;
  published_at: string | null;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets: RawAsset[];
};

export type ReleaseVerificationAsset = {
  filename: string;
  platform: DownloadPlatform;
  os: DesktopOs;
  label: string;
  architecture: string;
  sha256: string;
  size: number;
  downloadUrl: string;
  tag: string;
  publishedAt: string | null;
};

export type ReleaseVerification = {
  tag: string;
  publishedAt: string | null;
  releaseUrl: string;
  assets: ReleaseVerificationAsset[];
};

function parseSha256(digest: string | null): string | null {
  if (!digest?.startsWith("sha256:")) return null;
  const sha256 = digest.slice("sha256:".length);
  return /^[a-f0-9]{64}$/.test(sha256) ? sha256 : null;
}

function findAsset(
  release: RawRelease,
  { platform, label, architecture }: ExpectedAsset,
): ReleaseVerificationAsset | null {
  const entry = DOWNLOAD_ENTRIES[platform];
  for (const name of assetNames(entry)) {
    const asset = release.assets.find((a) => a.name === name);
    const sha256 = parseSha256(asset?.digest ?? null);
    if (!asset || !sha256) continue;
    return {
      filename: asset.name,
      platform,
      os: entry.os,
      label,
      architecture,
      sha256,
      size: asset.size,
      downloadUrl: asset.browser_download_url,
      tag: release.tag_name,
      publishedAt: release.published_at,
    };
  }
  return null;
}

// The latest full release, with each platform's newest build. Windows and
// Linux files are attached after the DMGs, so for a while after a release (or
// for good if a job fails) a platform's newest build is in an older one.
export async function getLatestReleaseVerification(): Promise<ReleaseVerification | null> {
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;

    const releases = ((await response.json()) as RawRelease[]).filter(
      ({ draft, prerelease }) => !draft && !prerelease,
    );
    const latest = releases.find((release) =>
      EXPECTED_ASSETS.some((expected) => findAsset(release, expected)),
    );
    if (!latest) return null;

    const assets = EXPECTED_ASSETS.flatMap((expected) => {
      for (const release of releases) {
        const asset = findAsset(release, expected);
        if (asset) return [asset];
      }
      return [];
    });

    return {
      tag: latest.tag_name,
      publishedAt: latest.published_at,
      releaseUrl: latest.html_url,
      assets,
    };
  } catch {
    return null;
  }
}

const versionOf = (tag: string) => tag.replace(/^v/, "");

export async function getReleaseSummary(): Promise<ReleaseSummary | null> {
  const release = await getLatestReleaseVerification();
  if (!release) return null;
  return {
    version: versionOf(release.tag),
    publishedAt: release.publishedAt,
    builds: Object.fromEntries(
      release.assets.map(({ platform, tag, publishedAt, size, downloadUrl }) => [
        platform,
        { version: versionOf(tag), publishedAt, size, href: downloadUrl },
      ]),
    ),
  };
}
