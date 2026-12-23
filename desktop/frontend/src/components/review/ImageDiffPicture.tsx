import { useState } from "react";
import { formatBytes } from "../../syncApi";
import type { Size } from "../imageFit";
import { imageUrl, type SideState } from "./changedImage";
import { ImageDiffCaption, type ImageTone } from "./ImageDiffCaption";
import { naturalSize } from "./imageLayers";

interface ImageDiffPictureProps {
  version: SideState;
  label: string;
  tone: ImageTone;
}

function instead(version: SideState, undecodable: boolean): string {
  switch (version.state) {
    case "loading":
      return "Loading…";
    case "failed":
      return version.message;
    case "tooLarge":
      return `Too large to show (${formatBytes(version.size)})`;
    case "notDownloaded":
      return "Kept in Git LFS, and not downloaded here";
    case "absent":
      return "No picture";
    case "shown":
      return undecodable ? "This picture can't be shown here" : "";
  }
}

/** One version of a changed picture over what it is and how big. */
export function ImageDiffPicture({ version, label, tone }: ImageDiffPictureProps) {
  const [drawn, setDrawn] = useState<{ of: SideState; natural: Size | null; failed: boolean } | null>(null);
  const now = drawn?.of === version ? drawn : null;
  const note = instead(version, now?.failed ?? false);
  return (
    <figure className="m-0 flex min-h-0 min-w-0 flex-1 flex-col items-center gap-2">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        {version.state === "shown" && !note ? (
          <img
            src={imageUrl(version)}
            alt={label}
            draggable={false}
            decoding="async"
            onLoad={(e) => setDrawn({ of: version, natural: naturalSize(e.currentTarget), failed: false })}
            onError={() => setDrawn({ of: version, natural: null, failed: true })}
            className="image-alpha-grid block max-h-full max-w-full select-none rounded-md object-contain ring-1 ring-[var(--border)]"
          />
        ) : (
          <p role={version.state === "failed" ? "alert" : undefined} className="max-w-[320px] text-center text-xs text-[var(--text-muted)]">
            {note}
          </p>
        )}
      </div>
      <figcaption className="flex max-w-full shrink-0">
        <ImageDiffCaption
          label={label}
          tone={tone}
          natural={now?.natural ?? null}
          bytes={version.state === "shown" ? version.size : null}
        />
      </figcaption>
    </figure>
  );
}
