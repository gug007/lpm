import { useCallback, useState } from "react";
import type { ReplyMedia } from "../../../conversation/types";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { MediaViewer } from "./MediaViewer";

// Where a reply's files load from, and its full-window viewer: closed until
// `open` names the file to show.
export function useMediaViewer(items: ReplyMedia[]) {
  const src = useGallerySrc();
  const [at, setAt] = useState<{ index: number; startAt?: number } | null>(null);
  const open = useCallback((index: number, startAt?: number) => setAt({ index, startAt }), []);
  const viewer =
    at && items[at.index] ? (
      <MediaViewer
        items={items}
        index={at.index}
        startAt={at.startAt}
        src={src}
        onStep={(index) => setAt({ index })}
        onClose={() => setAt(null)}
      />
    ) : null;
  return { src, open, viewer };
}
