import { useEffect } from "react";
import { Folder } from "lucide-react";
import { OpenPathInDefaultApp } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { HERE, openVideoSetup, refreshVideoSetup, useVideoSetupOf, videoSetupOf } from "../../store/videoSetup";
import { shortPath } from "../../toolkit";
import { isVideoSetUp, videoSetupRows } from "../../videoSetup";

type Tone = "ok" | "warn" | "wait";

const DOT: Record<Tone, string> = {
  ok: "bg-[var(--accent-green)]",
  warn: "bg-[var(--accent-amber)]",
  wait: "bg-[var(--text-muted)]",
};

const LINK =
  "flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

// The window's footer line: whether the next video will work, with the setup
// window one click away when it won't, and the videos folder beside it.
// `narratorIssue` is what the picked narrator still needs, like a key.
export function VideoReadiness({
  narratorIssue,
  videosDir,
}: {
  narratorIssue: string | null;
  videosDir: string | null;
}) {
  const parts = useVideoSetupOf(HERE, (s) => s.parts);
  const running = useVideoSetupOf(HERE, (s) => s.running);

  // A computer found ready stays ready, as the Video button treats it. An old skill
  // may have been updated since (explaincast_update.rs).
  useEffect(() => {
    const known = videoSetupOf(HERE).parts;
    if (!known || !isVideoSetUp(known) || known.some((p) => p.noQuality)) void refreshVideoSetup();
  }, []);

  const missing = parts ? videoSetupRows(parts).filter((p) => !p.ready).length : 0;
  const [tone, text, action]: [Tone, string, string | null] = running
    ? ["wait", "Installing…", "Show"]
    : !parts
      ? ["wait", "Checking…", null]
      : missing > 0
        ? ["warn", `${missing} ${missing === 1 ? "part" : "parts"} to install`, "Set up…"]
        : narratorIssue
          ? ["warn", narratorIssue, null]
          : ["ok", "Ready to record", null];

  const openFolder = () => {
    if (!videosDir) return;
    OpenPathInDefaultApp(videosDir).catch((err: unknown) =>
      toast.error("Couldn't open the videos folder", { description: String(err) }),
    );
  };

  return (
    <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">
      <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${DOT[tone]}`} />
      <span role="status" className="truncate">
        {text}
      </span>
      {action && (
        <button type="button" onClick={() => openVideoSetup()} className={`${LINK} font-medium text-[var(--text-primary)]`}>
          {action}
        </button>
      )}
      {videosDir && (
        <>
          <span aria-hidden className="text-[var(--text-muted)]">
            ·
          </span>
          <button type="button" onClick={openFolder} title={shortPath(videosDir)} className={LINK}>
            <Folder aria-hidden size={13} />
            Videos folder
          </button>
        </>
      )}
    </div>
  );
}
