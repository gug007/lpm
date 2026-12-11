import Link from "next/link";
import { Play } from "lucide-react";
import { AutoVideo } from "@/components/auto-video";
import { WINDOW_FRAME } from "@/components/home/demo-window";
import { lessonPoster } from "@/components/home/lesson-data";
import { YouTubeVideo } from "@/components/youtube-video";
import { lessonPath, MOBILE_PATH } from "@/lib/links";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";
import type { PhoneClip } from "./phone-clip";
import { SendLinkButton } from "./send-link-button";

// What a phone gets in an interactive demo's place: the lesson plays there,
// and the button sends the page on to a computer that can run the demo. The
// lesson's title sits in the card, not on the poster, whose light screenshots
// show through white text. A page with a clip loops that instead and links to
// the lesson, so the phone sees the app move without starting a long video.
// A video's poster loads even while CSS hides it, so the clip's poster is a
// picture whose source is blank at desktop widths: a phone fetches it straight
// from the server HTML, as the first screen's largest paint, and a computer
// never does. Once the page knows it is on a phone (deferMedia ends), the
// video lands on top of it with the same, already loaded, poster.
const DESKTOP_MEDIA = "(min-width: 768px)";
const BLANK_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function DesktopOnlyPrompt({
  lesson,
  message,
  clip,
  deferMedia = false,
  posterPriority = false,
}: {
  lesson: YouTubeLessonId;
  message: string;
  clip?: PhoneClip;
  deferMedia?: boolean;
  posterPriority?: boolean;
}) {
  const poster = lessonPoster(lesson);
  return (
    <div data-on-dark className={WINDOW_FRAME}>
      {clip ? (
        <div
          className="relative w-full bg-[#1e1e1e]"
          style={{ aspectRatio: `${clip.width} / ${clip.height}` }}
        >
          <picture>
            <source media={DESKTOP_MEDIA} srcSet={BLANK_IMAGE} />
            <img
              src={clip.poster}
              alt=""
              width={clip.width}
              height={clip.height}
              fetchPriority={posterPriority ? "high" : undefined}
              className="block h-full w-full"
            />
          </picture>
          {!deferMedia && (
            <AutoVideo
              src={clip.src}
              poster={clip.poster}
              label={clip.label}
              width={clip.width}
              height={clip.height}
              className="absolute inset-0 block h-full w-full"
            />
          )}
        </div>
      ) : (
        <YouTubeVideo
          lesson={lesson}
          poster={poster && { src: poster.src }}
          fetchPriority={posterPriority ? "high" : undefined}
        />
      )}
      <div className="flex flex-col items-center gap-3 border-t border-[#2e2e2e] px-5 py-5 text-center">
        {clip && poster ? (
          <a
            href={lessonPath(lesson)}
            className="inline-flex min-h-8 items-center gap-2 text-[14px] font-medium text-[#e5e5e5] underline decoration-[#4a4a4a] underline-offset-4 transition-colors hover:text-white hover:decoration-current"
          >
            <Play className="h-3.5 w-3.5" aria-hidden />
            Watch the {poster.kind.toLowerCase()}
            <span className="font-mono text-[12px] tabular-nums text-[#919191]">
              {poster.length}
            </span>
          </a>
        ) : (
          poster && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#919191]">
                {poster.label}
              </p>
              <p className="mt-0.5 text-lg font-bold tracking-tight text-[#e5e5e5]">
                {poster.title}
              </p>
            </div>
          )
        )}
        <p className="max-w-xs text-[13px] leading-relaxed text-[#919191]">
          {message}
        </p>
        <SendLinkButton
          variant="onDark"
          label="Send lpm to my computer"
          to="page"
        />
        <Link
          href={MOBILE_PATH}
          className="text-[12px] text-[#919191] underline decoration-[#4a4a4a] underline-offset-4 transition-colors hover:text-white hover:decoration-current"
        >
          Or check your computers from your phone
        </Link>
      </div>
    </div>
  );
}
