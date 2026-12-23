import { useRef, useState } from "react";
import { basename } from "../../path";
import { SegmentedControl } from "../ui/SegmentedControl";
import type { ImageReview, SideState } from "./changedImage";
import { ImageDiffLayers } from "./ImageDiffLayers";
import { ImageDiffPicture } from "./ImageDiffPicture";
import { IMAGE_DIFF_WAYS, useImageDiffWay } from "./imageDiffWay";
import { useChangedImage } from "./useChangedImage";

export interface ChangedImage {
  review: ImageReview;
  path: string;
  status?: string;
  /** Where a renamed picture was. */
  oldPath?: string;
}

interface ImageDiffProps extends ChangedImage {
  /** Takes all the room there is, rather than a set height a row can keep. */
  fill?: boolean;
}

function samePicture(a: SideState, b: SideState): boolean {
  return a.state === "shown" && b.state === "shown" && a.data === b.data;
}

/** A changed picture, before and after: side by side, or one over the other with
 *  a line to swipe or a slider to fade. */
export function ImageDiff({ review, path, status, oldPath, fill = false }: ImageDiffProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { old, new: now } = useChangedImage(ref, review, path, status, oldPath);
  const way = useImageDiffWay((s) => s.way);
  const setWay = useImageDiffWay((s) => s.setWay);
  const [undrawable, setUndrawable] = useState<SideState[]>([]);
  const same = samePicture(old, now);
  const layered =
    old.state === "shown" && now.state === "shown" && !same && !undrawable.includes(old) && !undrawable.includes(now);
  const moved = oldPath && oldPath !== path ? ` (was ${basename(oldPath)})` : "";

  return (
    <div ref={ref} className={`flex flex-col gap-3 px-4 py-3 ${fill ? "h-full" : "h-[340px]"}`}>
      {layered && (
        <div className="flex shrink-0 justify-center">
          <SegmentedControl value={way} options={IMAGE_DIFF_WAYS} onChange={setWay} variant="subtle" ariaLabel="Compare the pictures" />
        </div>
      )}
      {layered && way !== "sides" ? (
        <ImageDiffLayers before={old} after={now} way={way} onUndrawable={() => setUndrawable([old, now])} />
      ) : same ? (
        <ImageDiffPicture version={now} label={`Same picture${moved}`} tone="plain" />
      ) : (
        <div className="flex min-h-0 flex-1 gap-4">
          {old.state !== "absent" && (
            <ImageDiffPicture version={old} label={now.state === "absent" ? "Deleted" : "Before"} tone="before" />
          )}
          {(now.state !== "absent" || old.state === "absent") && (
            <ImageDiffPicture version={now} label={old.state === "absent" ? "Added" : "After"} tone="after" />
          )}
        </div>
      )}
    </div>
  );
}
