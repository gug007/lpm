import type { CSSProperties } from "react";
import { videoClock } from "../../../conversation/agentVideos";
import { useNow } from "../../../hooks/useNow";
import { doingLabel, type VideoInProgress } from "../../../videoProgress";
import { VideoSteps } from "../../VideoSteps";
import { VideoStepRing } from "./VideoStepRing";
import { VideoStill } from "./VideoStill";

// Over a picture the words and bars are light in every theme.
const ON_PICTURE = { "--text-primary": "#fff", "--accent-violet": "#a78bfa" } as CSSProperties;

// A video on its way, in the player it will be: how far its step is where Play
// will be, what it's doing and how long is left, and its four steps as the bar.
export function VideoMakingFrame({
  video,
  still,
  since,
  small = false,
}: {
  video: VideoInProgress;
  still: string | null;
  /** When it was asked for, in epoch ms. */
  since: number;
  small?: boolean;
}) {
  const now = useNow(true);
  return (
    <div style={ON_PICTURE} className="absolute inset-0 text-white">
      <VideoStill still={still} />
      {still && <span aria-hidden className="absolute inset-0 bg-black/50" />}
      <span className="absolute inset-0 flex items-center justify-center">
        <VideoStepRing video={video} size={small ? 44 : 60} />
      </span>
      <div
        className={`absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-b from-transparent via-black/65 to-black/90 tabular-nums ${
          small ? "gap-1.5 px-3 pb-2.5 pt-8 text-[11.5px]" : "gap-2.5 px-4 pb-3.5 pt-12 text-[12.5px]"
        }`}
      >
        <span className="flex justify-between gap-3">
          <span role="status" className="min-w-0 truncate">
            {doingLabel(video)}
          </span>
          <span className="shrink-0">{videoClock(video, since, now)}</span>
        </span>
        <VideoSteps video={video} />
      </div>
    </div>
  );
}
