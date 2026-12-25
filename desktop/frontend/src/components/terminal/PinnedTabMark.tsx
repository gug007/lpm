import { Pin } from "lucide-react";
import { Tooltip } from "../ui/Tooltip";

const WHAT = "Pinned (right-click to unpin)";

export function PinnedTabMark() {
  return (
    <Tooltip content={WHAT} side="bottom">
      <span role="img" aria-label={WHAT} className="flex shrink-0 items-center opacity-70">
        <Pin size={11} />
      </span>
    </Tooltip>
  );
}
