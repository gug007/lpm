import { useEffect } from "react";
import { ANSWER_VIDEO_DEPTHS, type AnswerVideoDepth } from "../../../conversation/answerVideo";
import { isPeerName } from "../../../peer/markers";
import { refreshVideoSetup, useVideoSetup } from "../../../store/videoSetup";
import { isVideoSetUp } from "../../../videoSetup";
import { VideoVoiceLine } from "../../VideoVoiceLine";
import { useConversationScope } from "../conversationScope";
import { AnswerVideoDepthRow } from "./AnswerVideoDepthRow";

// What resting on an answer's Video button shows: how deep the video goes, one
// click from starting it, and who will narrate it. Before the one-time setup it
// only says that comes first. The narrator is this Mac's, so it's left out for
// a chat on another.
export function AnswerVideoCard({
  depth,
  onStart,
}: {
  depth: AnswerVideoDepth;
  onStart: (depth: AnswerVideoDepth) => void;
}) {
  const { projectName } = useConversationScope();
  const elsewhere = isPeerName(projectName);
  const parts = useVideoSetup((s) => s.parts);
  useEffect(() => {
    if (!elsewhere && useVideoSetup.getState().parts === null) void refreshVideoSetup();
  }, [elsewhere]);

  if (!elsewhere && parts && !isVideoSetUp(parts)) {
    return <span className="block px-2.5 py-1.5 text-[var(--text-primary)]">Explain in a video · one-time setup first</span>;
  }
  return (
    <span className="flex w-[292px] flex-col text-[var(--text-primary)]">
      <span className="flex flex-col px-1.5 pb-0.5 pt-1.5">
        <span className="flex h-7 items-center px-2 text-[11.5px] text-[var(--text-muted)]">Explain this answer in a video</span>
        <span role="group" aria-label="How far it goes" className="flex flex-col">
          {ANSWER_VIDEO_DEPTHS.map((option) => (
            <AnswerVideoDepthRow
              key={option.id}
              name={option.name}
              length={option.length}
              on={option.id === depth}
              onPick={() => onStart(option.id)}
            />
          ))}
        </span>
        <span className="px-2 pb-2 pt-1 text-[11.5px] leading-[1.45] text-[var(--text-muted)]">
          Ready in 5 to 15 minutes. Keep working.
        </span>
      </span>
      {!elsewhere && <VideoVoiceLine />}
    </span>
  );
}
