import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { sentences } from "../../captions";
import type { GalleryChapter } from "../../gallery/galleryModel";
import { copyText } from "../files/fileActions";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useCaptions } from "../useCaptions";
import { GalleryMoments } from "./GalleryMoments";
import { DETAILS_HEADING } from "./galleryStyles";

type Part = "chapters" | "transcript";

const PARTS: readonly { value: Part; label: string }[] = [
  { value: "chapters", label: "Chapters" },
  { value: "transcript", label: "Transcript" },
];

// The open video's chapters, and what it says as sentences when it has captions.
export function GalleryVideoParts({
  chapters,
  captions,
  video,
}: {
  chapters: GalleryChapter[];
  // Where its captions load from.
  captions: string | null;
  // The playing video; null until it's on screen.
  video: HTMLVideoElement | null;
}) {
  const [picked, setPicked] = useState<Part>("chapters");
  const read = useCaptions(captions);
  const said = useMemo(() => sentences(read), [read]);
  const parts = useMemo(() => chapters.map(({ at, title }) => ({ at, text: title })), [chapters]);
  const both = parts.length > 0 && said.length > 0;
  const part: Part = both ? picked : said.length > 0 ? "transcript" : "chapters";
  if (parts.length === 0 && said.length === 0) return null;

  return (
    <section className="flex flex-col gap-0.5">
      <div className="mb-1.5 flex min-h-5 items-center justify-between gap-2">
        {both ? (
          <SegmentedControl value={part} options={PARTS} onChange={setPicked} ariaLabel="About the video" />
        ) : (
          <h2 className={DETAILS_HEADING}>{part === "chapters" ? "Chapters" : "Transcript"}</h2>
        )}
        {part === "transcript" && (
          <button
            type="button"
            title="Copy the transcript"
            onClick={() => void copyText(said.map((s) => s.text).join(" "), "Transcript copied")}
            className="-mr-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Copy size={12} />
            Copy
          </button>
        )}
      </div>
      <GalleryMoments key={part} moments={part === "chapters" ? parts : said} video={video} />
    </section>
  );
}
