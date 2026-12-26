import { TriangleAlert } from "lucide-react";
import type { AgentVideo } from "../../../conversation/agentVideos";
import { failedLabel } from "../../../conversation/answerVideo";
import { AgentVideoStill } from "./AgentVideoStill";

// A video that came to nothing: why, over the last there was to see of it.
export function AgentVideoFailed({ video, still }: { video: AgentVideo; still: string | null }) {
  const why = failedLabel(video);
  return (
    <div className="absolute inset-0 text-white">
      <AgentVideoStill still={still} />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/75 px-5 text-center">
        <TriangleAlert size={24} aria-hidden className="mb-1.5 shrink-0 text-red-300" />
        <span className="text-[13px] font-medium">The video didn’t finish</span>
        <span title={why} className="line-clamp-2 max-w-[420px] text-[12px] text-white/75">
          {why}
        </span>
      </div>
    </div>
  );
}
