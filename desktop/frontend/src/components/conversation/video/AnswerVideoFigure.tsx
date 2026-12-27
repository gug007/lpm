import type { AnswerVideo } from "../../../conversation/answerVideo";
import { AnswerVideoFailed } from "./AnswerVideoFailed";
import { AnswerVideoMaking } from "./AnswerVideoMaking";
import { AnswerVideoReady } from "./AnswerVideoReady";

// An answer's video under it: on its way, ready to play, or stopped.
export function AnswerVideoFigure({ video, onAgain }: { video: AnswerVideo; onAgain: () => void }) {
  if (video.stage === "making") return <AnswerVideoMaking video={video} />;
  if (video.stage === "failed") return <AnswerVideoFailed video={video} onAgain={onAgain} />;
  return video.media ? <AnswerVideoReady video={video} media={video.media} onAgain={onAgain} /> : null;
}
