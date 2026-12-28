import { useEffect, useMemo, useRef, useState } from "react";
import { answerVideoTitle, askAboutMoment, type AnswerVideo } from "../../../conversation/answerVideo";
import type { ReplyMedia } from "../../../conversation/types";
import { videoPlace } from "../../../conversation/videoPlace";
import { closeAnswerVideo, openAnswerVideo, useAnswerVideoStore } from "../../../store/answerVideo";
import { betterThan, VIDEO_QUALITY_INFO } from "../../../videoQuality";
import { clock } from "../../mediaPreview";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { MediaVideoPlayer } from "../media/MediaVideoPlayer";
import { MediaVideoPoster } from "../media/MediaVideoPoster";
import { useMediaViewer } from "../media/useMediaViewer";
import { AnswerVideoFrame } from "./AnswerVideoFrame";
import { AnswerVideoMenu } from "./AnswerVideoMenu";
import { AnswerVideoUnfinished } from "./AnswerVideoUnfinished";

const PILL = `${PILL_BUTTON} h-7 shrink-0 whitespace-nowrap tabular-nums`;

// A finished video under its answer, playing in place. Asking about a moment
// puts what's said there in the composer, to finish the question. One in Low
// quality can be made again as it is, but sharper.
export function AnswerVideoReady({
  video,
  media,
  onAgain,
}: {
  video: AnswerVideo;
  media: ReplyMedia;
  onAgain: () => void;
}) {
  const { video: actions, resolve, edit } = useConversationScope();
  const open = useAnswerVideoStore((s) => s.open === video.id);
  const shown = useMemo(
    () => ({ ...media, path: resolve(media.path), poster: media.poster && resolve(media.poster) }),
    [media, resolve],
  );
  const { src, open: openWindow, viewer } = useMediaViewer([shown]);
  const playing = useRef<HTMLVideoElement | null>(null);
  const [seconds, setSeconds] = useState(() => Math.floor(videoPlace(shown.path)));
  // One that played doesn't start by itself when its row is drawn again.
  useEffect(
    () => () => {
      if (playing.current) closeAnswerVideo(video.id);
    },
    [video.id],
  );
  const title = answerVideoTitle(video);
  const poster = shown.poster ? src(shown.poster, shown.version) : null;
  const sharper = video.quality === "low" ? betterThan(video.quality)[0] : undefined;
  const ask = () => {
    playing.current?.pause();
    const at = playing.current?.currentTime ?? seconds;
    edit(askAboutMoment(video, at, clock(Math.floor(at))));
  };
  return (
    <>
      <AnswerVideoFrame
        caption={
          <span title={title} className="min-w-0 flex-1 truncate">
            {title}
          </span>
        }
        actions={
          <>
            {open ? (
              <button type="button" onClick={ask} className={PILL}>
                Ask about {clock(seconds)}
              </button>
            ) : (
              sharper && (
                <button
                  type="button"
                  title={`Makes it in ${VIDEO_QUALITY_INFO[sharper].name} quality. Keeps the script and the voice.`}
                  onClick={() => actions?.remake(video.id, sharper)}
                  className={PILL}
                >
                  Make it sharper
                </button>
              )
            )}
            <AnswerVideoMenu video={video} path={shown.path} onAgain={onAgain} />
          </>
        }
      >
        {open ? (
          <MediaVideoPlayer
            media={shown}
            poster={poster}
            lines={video.lines}
            onOpen={(at, back) => openWindow(0, at, back)}
            onTime={(el) => {
              playing.current = el;
              setSeconds(Math.floor(el.currentTime));
            }}
          />
        ) : (
          <MediaVideoPoster name={title} media={shown} poster={poster} onPlay={() => openAnswerVideo(video.id)} />
        )}
      </AnswerVideoFrame>
      {video.unfinished && <AnswerVideoUnfinished {...video.unfinished} />}
      {viewer}
    </>
  );
}
