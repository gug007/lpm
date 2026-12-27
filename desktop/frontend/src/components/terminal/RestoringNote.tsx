import { useDelayedFlag } from "../../hooks/useDelayedFlag";
import { RefreshIcon } from "../icons";
import { RestoringFrom } from "./RestoringFrom";

const SAY_WHO_AFTER_MS = 3000;

/** How many tabs are on their way back and, once that drags on, from where. */
export function RestoringNote({ count, peerSlug }: { count: number; peerSlug: string | null }) {
  const late = useDelayedFlag(peerSlug !== null, SAY_WHO_AFTER_MS);
  return (
    <div role="status" className="flex flex-col items-center gap-3 text-xs">
      <span className="flex animate-spin motion-reduce:animate-none">
        <RefreshIcon />
      </span>
      <p>
        Bringing back {count} {count === 1 ? "tab" : "tabs"}…
      </p>
      {late && peerSlug && <RestoringFrom slug={peerSlug} />}
    </div>
  );
}
