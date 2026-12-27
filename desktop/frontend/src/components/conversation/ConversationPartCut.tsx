import { useState } from "react";
import { missingWords } from "../../conversation/cutPart";
import type { ConversationPart as Part } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { HAIRLINE, LINK_BUTTON } from "./conversationScope";

// How much of a part was left out, at the side it's missing from, and the way
// to read all of it. `boxed` when it's in the part's own box.
export function ConversationPartCut({
  part,
  boxed = false,
  load,
}: {
  part: Part;
  boxed?: boolean;
  load?: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const words = missingWords(part);
  if (!words) return null;
  const run = () => {
    setLoading(true);
    load?.()
      .catch(() => toast.error("Couldn't load the rest", { description: "Try again in a moment." }))
      .finally(() => setLoading(false));
  };
  return (
    <div
      className={`flex min-h-[30px] items-center gap-2 text-xs text-[var(--text-muted)] ${boxed ? `px-2.5 ${part.earlier ? "border-b" : "border-t"} ${HAIRLINE}` : ""}`}
    >
      <span className="min-w-0 tabular-nums">{words}</span>
      {load && (
        <button type="button" disabled={loading} onClick={run} className={`ml-auto ${LINK_BUTTON}`}>
          {loading ? "Loading…" : "Load all"}
        </button>
      )}
    </div>
  );
}
