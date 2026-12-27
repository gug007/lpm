import { useCallback, useState } from "react";
import type { ReplyMedia } from "../../../conversation/types";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { MediaViewer } from "./MediaViewer";

/** Something to view: a file, or with a `name` a picture that's in none. */
export type ViewedMedia = ReplyMedia & { name?: string };

// Where a reply's files load from, and its full-window viewer: closed until
// `open` names the file to show. `srcOf` finds pictures that are in no file.
export function useMediaViewer(items: ViewedMedia[], srcOf?: (path: string) => string | null) {
  const gallery = useGallerySrc();
  const src = srcOf ?? gallery;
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
