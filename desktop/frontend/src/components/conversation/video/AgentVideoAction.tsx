import { useState } from "react";
import { againAsk, stopAsk, type AgentVideo } from "../../../conversation/agentVideos";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";

const BUTTON = `${PILL_BUTTON} h-7 shrink-0 whitespace-nowrap disabled:opacity-60`;

// What can be done with a video beside its name. Its agent makes it, so stopping
// it, or another go at it, is asked of the agent in the chat.
export function AgentVideoAction({ video, several }: { video: AgentVideo; several: boolean }) {
  const { send } = useConversationScope();
  // The run it was asked of: a later one can be stopped again.
  const [askedOf, setAskedOf] = useState<number>();
  if (video.stage === "ready") return null;
  const making = video.stage === "making";
  const asked = askedOf === video.runAt;
  const ask = () => {
    if (send(making ? stopAsk(video, several) : againAsk(video, several))) setAskedOf(video.runAt);
  };
  return (
    <button type="button" disabled={asked} onClick={ask} className={BUTTON}>
      {making ? (asked ? "Stopping…" : "Stop") : "Try again"}
    </button>
  );
}
