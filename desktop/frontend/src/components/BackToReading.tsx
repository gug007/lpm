import type { RefObject } from "react";
import { AudioLines, X } from "lucide-react";
import { useLostReading } from "../tts/followReading";
import { FLOATING_PILL, FLOATING_SURFACE } from "./conversation/conversationScope";

// Back to the words being read, once the reader scrolled away from them in this
// conversation or file. Closing it leaves them where they are.
export function BackToReading({
  scroller,
  className = "top-3",
}: {
  scroller: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const lost = useLostReading((s) => (s.lost && s.lost.scroller === scroller.current ? s.lost : null));
  if (!lost) return null;
  return (
    <div className={`${FLOATING_PILL} ${FLOATING_SURFACE} ${className} z-20`}>
      <button
        type="button"
        onClick={lost.back}
        className="flex items-center gap-1.5 rounded-l-full py-1.5 pl-3 pr-2 text-[var(--accent-blue)] hover:bg-[var(--bg-hover)]"
      >
        <AudioLines size={13} aria-hidden="true" />
        Back to reading
      </button>
      <button
        type="button"
        aria-label="Close"
        onClick={lost.dismiss}
        className="rounded-r-full py-1.5 pl-1.5 pr-2.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
