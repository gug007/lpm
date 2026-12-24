import type { AnswerVideo } from "../../../conversation/answerVideo";
import { AnswerVideoFailed } from "./AnswerVideoFailed";
import { AnswerVideoMaking } from "./AnswerVideoMaking";
import { AnswerVideoPlayer } from "./AnswerVideoPlayer";
import { AnswerVideoReady } from "./AnswerVideoReady";

// An answer's video under it. On its way, ready and stopped are the same
// height, so what's being read doesn't move as one turns into the next.
export function AnswerVideoStrip({ video, open, onAgain }: { video: AnswerVideo; open: boolean; onAgain: () => void }) {
  if (video.stage === "making") return <AnswerVideoMaking video={video} />;
  if (video.stage === "failed") return <AnswerVideoFailed video={video} onAgain={onAgain} />;
  if (!video.media) return null;
  return open ? (
    <AnswerVideoPlayer video={video} media={video.media} />
  ) : (
    <AnswerVideoReady video={video} media={video.media} onAgain={onAgain} />
  );
}
