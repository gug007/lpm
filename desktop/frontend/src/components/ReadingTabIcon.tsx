import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { useTTSStore } from "../store/tts";
import { ReadingBars } from "./ReadingBars";

// A tab whose reply is being read aloud shows the reading in place of its
// icon, so it stands out from the other chats wherever the reader has gone.
export function ReadingTabIcon({ terminalId, children }: { terminalId: string; children?: ReactNode }) {
  const status = useTTSStore((s) => (s.origin?.terminalId === terminalId ? s.status : "idle"));
  if (status === "idle") return <>{children}</>;
  if (status === "loading") {
    return <LoaderCircle size={14} aria-label="Preparing voice" className="animate-spin text-[var(--accent-blue)]" />;
  }
  const playing = status === "playing";
  return <ReadingBars playing={playing} className={playing ? "text-[var(--accent-blue)]" : ""} />;
}
