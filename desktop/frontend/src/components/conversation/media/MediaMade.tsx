import type { ReplyMedia } from "../../../conversation/types";
import { MediaGrid } from "./MediaGrid";
import { MediaImage } from "./MediaImage";
import { MediaVideo } from "./MediaVideo";

// What lpm made for the reply, under its words: each video, then the image
// alone at its own shape or several in a grid. `onOpen` takes the place in
// `media` to open at full window, and where a video was.
export function MediaMade({
  media,
  src,
  onOpen,
}: {
  media: ReplyMedia[];
  src: (path: string) => string | null;
  onOpen: (index: number, at?: number) => void;
}) {
  const placed = media.map((m, index) => ({ m, index }));
  const videos = placed.filter(({ m }) => m.kind === "video");
  const images = placed.filter(({ m }) => m.kind === "image");
  return (
    <div className="mt-3.5 flex flex-col gap-4">
      {videos.map(({ m, index }) => (
        <MediaVideo key={m.path} media={m} src={src} onOpen={(at) => onOpen(index, at)} />
      ))}
      {images.length === 1 && (
        <MediaImage media={images[0].m} src={src(images[0].m.path)} onOpen={() => onOpen(images[0].index)} />
      )}
      {images.length > 1 && (
        <MediaGrid media={images.map(({ m }) => m)} src={src} onOpen={(i) => onOpen(images[i].index)} />
      )}
    </div>
  );
}
