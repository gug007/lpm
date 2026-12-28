import { useEffect, useState } from "react";
import type { AgentDialog } from "../../agentDialog";

// The terminal grows to hold the whole question almost at once, where it can.
const GROWS_MS = 1200;

// Says how much of the question's start, and how many of its answers, its
// terminal has no room to draw.
export function ConversationAskFolded({ dialog }: { dialog: Pick<AgentDialog, "folded" | "unlisted"> }) {
  const { folded = 0, unlisted = 0 } = dialog;
  const cut = folded + unlisted > 0;
  const [stays, setStays] = useState(false);
  useEffect(() => {
    if (!cut) return;
    const timer = setTimeout(() => setStays(true), GROWS_MS);
    return () => {
      clearTimeout(timer);
      setStays(false);
    };
  }, [cut]);
  if (!cut || !stays) return null;
  return (
    <p className="text-xs text-[var(--accent-amber-text)]">
      {folded > 0 && `The start is cut off: ${folded} more ${folded === 1 ? "line" : "lines"} above.`}
      {folded > 0 && unlisted > 0 && " "}
      {unlisted > 0 && `${unlisted} more ${unlisted === 1 ? "answer is" : "answers are"} in the terminal.`}
    </p>
  );
}
