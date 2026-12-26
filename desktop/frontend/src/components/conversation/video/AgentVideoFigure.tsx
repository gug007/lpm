import { useMemo, useState } from "react";
import { videoCaption } from "../../../conversation/agentVideos";
import type { ReplyMedia } from "../../../conversation/types";
import { keepPlaying } from "../../../conversation/videoHandover";
import { useMakingVideosStore } from "../../../store/makingVideos";
import { formatDuration } from "../../mediaPreview";
import { useConversationScope, useConversationState } from "../conversationScope";
import { MediaVideoPlayer } from "../media/MediaVideoPlayer";
import { MediaVideoPoster } from "../media/MediaVideoPoster";
import { useMediaViewer } from "../media/useMediaViewer";
import { AgentVideoAction } from "./AgentVideoAction";
import { AgentVideoFailed } from "./AgentVideoFailed";
import { AgentVideoMaking } from "./AgentVideoMaking";

const NONE: ReplyMedia[] = [];

// One video the agent makes, asked for at `since`: the player it will be, the
// same size from the start, with how far it is where Play will be. `several` is
// for one of two or more, side by side.
export function AgentVideoFigure({ id, since, several }: { id: string; since: number; several: boolean }) {
  const { resolve } = useConversationScope();
  const video = useConversationState((state) => state.agentVideos?.get(id));
  const [started, setStarted] = useState(false);
  const media = video?.media;
  const shown = useMemo(
    () => (media ? [{ ...media, path: resolve(media.path), poster: media.poster && resolve(media.poster) }] : NONE),
    [media, resolve],
  );
  const { src, open, viewer } = useMediaViewer(shown);
  if (!video) return null;
  const [made] = shown;
  const still = video.still ? src(resolve(video.still)) : null;
  const poster = made?.poster ? src(made.poster) : still;
  const caption = videoCaption(video, several);
  const play = () => {
    setStarted(true);
    useMakingVideosStore.getState().open([id]);
  };
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2 leading-normal">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-[#17151c]">
        {video.stage === "failed" ? (
          <AgentVideoFailed video={video} still={still} />
        ) : !made ? (
          <AgentVideoMaking video={video} still={still} since={since} small={several} />
        ) : started ? (
          <MediaVideoPlayer
            media={made}
            poster={poster}
            onOpen={(at) => open(0, at)}
            onTime={(el) => keepPlaying(made.path, el)}
          />
        ) : (
          <MediaVideoPoster
            name={video.title}
            poster={poster}
            length={formatDuration(made.duration ?? 0)}
            onPlay={play}
          />
        )}
      </div>
      <figcaption className="flex h-7 items-center gap-2">
        <span title={caption} className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-muted)]">
          {caption}
        </span>
        <AgentVideoAction video={video} several={several} />
      </figcaption>
      {viewer}
    </figure>
  );
}
