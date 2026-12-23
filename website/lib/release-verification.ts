import "server-only";
import {
  assetNames,
  DOWNLOAD_ENTRIES,
  type DesktopOs,
  type DownloadPlatform,
  type ReleaseSummary,
} from "./downloads";
import { REPO_API_URL } from "./links";

const LATEST_RELEASE_API = `${REPO_API_URL}/releases/latest`;
const RECENT_RELEASES_API = `${REPO_API_URL}/releases?per_page=30`;

type ExpectedAsset = {
  platform: DownloadPlatform;
  label: string;
  architecture: string;
  required: boolean;
};

// The Windows and Linux files are attached by later release jobs, so for a
// while after each release (or for good if a job fails) only the DMGs exist.
const EXPECTED_ASSETS: ExpectedAsset[] = [
  { platform: "mac-arm", label: "macOS Apple Silicon", architecture: "arm64", required: true },
  { platform: "mac-intel", label: "macOS Intel", architecture: "x86_64", required: true },
  { platform: "windows-x64", label: "Windows installer", architecture: "x64", required: false },
  { platform: "linux-deb", label: "Linux .deb", architecture: "amd64", required: false },
  { platform: "linux-rpm", label: "Linux .rpm", architecture: "amd64", required: false },
  { platform: "linux-appimage", label: "Linux AppImage", architecture: "amd64", required: false },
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
  prerelease?: boolean;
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
  // The release it comes from: an earlier one when the latest has no such build.
  tag: string;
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

async function fetchGithub<T>(url: string): Promise<T | null> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
    next: { revalidate: 300 },
  });
  return response.ok ? ((await response.json()) as T) : null;
}

function findAsset(
  release: RawRelease,
  expected: ExpectedAsset,
): ReleaseVerificationAsset | null {
  const entry = DOWNLOAD_ENTRIES[expected.platform];
  const asset = assetNames(entry)
    .map((name) => release.assets.find((a) => a.name === name))
    .find((found) => found !== undefined);
  const sha256 = parseSha256(asset?.digest ?? null);
  if (!asset || !sha256) return null;
  return {
    filename: asset.name,
    platform: expected.platform,
    os: entry.os,
    label: expected.label,
    architecture: expected.architecture,
    sha256,
    size: asset.size,
    downloadUrl: asset.browser_download_url,
    tag: release.tag_name,
  };
}

// The newest stable release that has the build, or null when none of the
// recent ones do.
async function findEarlierAsset(
  expected: ExpectedAsset,
): Promise<ReleaseVerificationAsset | null> {
  const recent = await fetchGithub<RawRelease[]>(RECENT_RELEASES_API).catch(
    () => null,
  );
  for (const release of recent ?? []) {
    if (release.prerelease) continue;
    const asset = findAsset(release, expected);
    if (asset) return asset;
  }
  return null;
}

export async function getLatestReleaseVerification(): Promise<ReleaseVerification | null> {
  try {
    const release = await fetchGithub<RawRelease>(LATEST_RELEASE_API);
    if (!release) return null;
    const assets: ReleaseVerificationAsset[] = [];

    for (const expected of EXPECTED_ASSETS) {
      const asset = findAsset(release, expected);
      if (!asset && expected.required) return null;
      const available = asset ?? (await findEarlierAsset(expected));
      if (available) assets.push(available);
    }

    return {
      tag: release.tag_name,
      publishedAt: release.published_at,
      releaseUrl: release.html_url,
      assets,
    };
  } catch {
    return null;
  }
}

export async function getReleaseSummary(): Promise<ReleaseSummary | null> {
  const release = await getLatestReleaseVerification();
  if (!release) return null;
  return {
    version: release.tag.replace(/^v/, ""),
    publishedAt: release.publishedAt,
    sizes: Object.fromEntries(
      release.assets.map(({ platform, size }) => [platform, size]),
    ),
    older: Object.fromEntries(
      release.assets
        .filter(({ tag }) => tag !== release.tag)
        .map(({ platform, tag, downloadUrl }) => [
          platform,
          { version: tag.replace(/^v/, ""), href: downloadUrl },
        ]),
    ),
  };
}
