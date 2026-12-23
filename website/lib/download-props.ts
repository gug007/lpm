import { trackDownload, type DownloadSource } from "./analytics";
import {
  downloadHref,
  type DownloadEntry,
  type ReleaseSummary,
} from "./downloads";

// What a link to `entry`'s build needs: its file, and the click counted.
export function downloadProps(
  entry: DownloadEntry,
  release: ReleaseSummary | null,
  source: DownloadSource,
) {
  const href = downloadHref(entry, release);
  return {
    href,
    onClick: () => trackDownload({ source, platform: entry.platform, href }),
  };
}
