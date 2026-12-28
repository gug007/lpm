import { useCallback, useRef, useState } from "react";
import type { ReplyMedia } from "../../../conversation/types";
import type { SrcOf } from "../../fileMedia";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { MediaViewer } from "./MediaViewer";

/** Something to view: a file, or with a `name` a picture that's in none. */
export type ViewedMedia = ReplyMedia & { name?: string };

/** Takes a video in the chat to where its full window was left. */
export type Back = (seconds: number) => void;

// Where a reply's files load from, and its full-window viewer: closed until
// `open` names the file to show. `srcOf` finds pictures that are in no file.
export function useMediaViewer(items: ViewedMedia[], srcOf?: SrcOf) {
  const gallery = useGallerySrc();
  const src = srcOf ?? gallery;
  const [at, setAt] = useState<{ index: number; startAt?: number } | null>(null);
  const inChat = useRef<{ index: number; back: Back } | null>(null);
  const reached = useRef<number | null>(null);
  const open = useCallback((index: number, startAt?: number, back?: Back) => {
    inChat.current = back ? { index, back } : null;
    reached.current = null;
    setAt({ index, startAt });
  }, []);
  const leave = (next: { index: number } | null) => {
    if (reached.current !== null && inChat.current?.index === at?.index) inChat.current?.back(reached.current);
    reached.current = null;
    setAt(next);
  };
  const viewer =
    at && items[at.index] ? (
      <MediaViewer
        items={items}
        index={at.index}
        startAt={at.startAt}
        src={src}
        onTime={(seconds) => {
          reached.current = seconds;
        }}
        onStep={(index) => leave({ index })}
        onClose={() => leave(null)}
      />
    ) : null;
  return { src, open, viewer };
}
