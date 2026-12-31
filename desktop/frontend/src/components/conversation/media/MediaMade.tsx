import type { ReplyMedia } from "../../../conversation/types";
import type { SrcOf } from "../../fileMedia";
import { MediaAudio } from "./MediaAudio";
import { MediaGrid } from "./MediaGrid";
import { MediaImage } from "./MediaImage";
import { MediaVideo } from "./MediaVideo";
import type { Back } from "./useMediaViewer";

// What lpm made for the reply, under its words: each video and sound, then the
// image alone at its own shape or several in a grid. `onOpen` takes the place in
// `media` to open at full window, and where a video was.
export function MediaMade({
  media,
  sounds,
  src,
  onOpen,
}: {
  media: ReplyMedia[];
  sounds: ReplyMedia[];
  src: SrcOf;
  onOpen: (index: number, at?: number, back?: Back) => void;
}) {
  const placed = media.map((m, index) => ({ m, index }));
  const videos = placed.filter(({ m }) => m.kind === "video");
  const images = placed.filter(({ m }) => m.kind === "image");
  return (
    <div className="mt-3.5 flex flex-col gap-4">
      {videos.map(({ m, index }) => (
        <MediaVideo
          key={`${m.path}?${m.version ?? ""}`}
          media={m}
          src={src}
          onOpen={(at, back) => onOpen(index, at, back)}
        />
      ))}
      {sounds.map((m) => (
        <MediaAudio key={`${m.path}?${m.version ?? ""}`} media={m} />
      ))}
      {images.length === 1 && (
        <MediaImage media={images[0].m} src={src(images[0].m.path, images[0].m.version)} onOpen={() => onOpen(images[0].index)} />
      )}
      {images.length > 1 && (
        <MediaGrid media={images.map(({ m }) => m)} src={src} onOpen={(i) => onOpen(images[i].index)} />
      )}
    </div>
  );
}
