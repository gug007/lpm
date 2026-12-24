import { useMemo, useRef, useState } from "react";
import { answerVideoTitle, askAboutMoment, type AnswerVideo } from "../../../conversation/answerVideo";
import type { ReplyMedia } from "../../../conversation/types";
import { closeAnswerVideo } from "../../../store/answerVideo";
import { clock } from "../../mediaPreview";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { MediaVideoPlayer } from "../media/MediaVideoPlayer";
import { useMediaViewer } from "../media/useMediaViewer";

// An answer's video playing under it. Asking about a moment puts what's said
// there in the composer, to finish the question.
export function AnswerVideoPlayer({ video, media }: { video: AnswerVideo; media: ReplyMedia }) {
  const { resolve, edit } = useConversationScope();
  const shown = useMemo(
    () => ({ ...media, path: resolve(media.path), poster: media.poster && resolve(media.poster) }),
    [media, resolve],
  );
  const { src, open, viewer } = useMediaViewer([shown]);
  const playing = useRef<HTMLVideoElement | null>(null);
  const [seconds, setSeconds] = useState(0);
  const now = clock(seconds);
  const ask = () => {
    playing.current?.pause();
    edit(askAboutMoment(video, playing.current?.currentTime ?? seconds, now));
  };
  return (
    <figure data-find-skip className="m-0 mt-2.5 flex w-[640px] max-w-full flex-col gap-2 leading-normal">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-black">
        <MediaVideoPlayer
          media={shown}
          poster={shown.poster ? src(shown.poster) : null}
          onOpen={(at) => open(0, at)}
          onTime={(el) => {
            playing.current = el;
            setSeconds(Math.floor(el.currentTime));
          }}
        />
      </div>
      <figcaption className="flex h-7 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-muted)]">{answerVideoTitle(video)}</span>
        <button type="button" onClick={ask} className={`${PILL_BUTTON} h-7 shrink-0 tabular-nums`}>
          Ask about {now}
        </button>
        <button type="button" onClick={() => closeAnswerVideo(video.id)} className={`${PILL_BUTTON} h-7 shrink-0`}>
          Close
        </button>
      </figcaption>
      {viewer}
    </figure>
  );
}
