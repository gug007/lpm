import { BrowserOpenURL } from "../../bridge/runtime";
import { useVideoSetupPlace } from "../hooks/useVideoSetupPlace";
import { closeVideoSetup, installVideoSetup, useVideoSetupOf } from "../store/videoSetup";
import { videoSetupQueue, videoSetupRows } from "../videoSetup";
import { VideoIcon } from "./icons";
import { BTN_QUIET } from "./ui/buttons";
import { VideoSetupRow } from "./VideoSetupRow";

const HOMEBREW_URL = "https://brew.sh";

const PRIMARY_BTN =
  "rounded-lg bg-[var(--accent-violet)] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40";

// Every part a computer needs for videos, whether it's there, and one button
// that installs the rest. Closing the window leaves an install running; what was
// asked for goes on when it's done.
export function VideoSetupBody({ computer }: { computer: string }) {
  const { parts, running, runs, errors } = useVideoSetupOf(computer, (setup) => setup);
  const at = useVideoSetupPlace(computer);
  if (!parts) return null;

  const rows = videoSetupRows(parts);
  const queue = videoSetupQueue(parts);
  const needsHomebrew = rows.some((p) => p.needsHomebrew);
  const failed = Object.keys(errors).length > 0;
  const label = running ? "Installing…" : failed ? "Try again" : "Install all";

  return (
    <>
      <div className="flex items-start gap-3 px-5 pt-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-violet)]/15 text-[var(--accent-violet)] [&>svg]:h-[17px] [&>svg]:w-[17px]">
          <VideoIcon />
        </span>
        <div className="min-w-0 pt-0.5">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">Set up video answers</h3>
          <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
            A one-time setup on {at.name}. After it, any prompt can come back as a narrated video, and any answer can be
            explained in one.
          </p>
        </div>
      </div>
      <div className="px-5 pt-3">
        {rows.map((part) => (
          <VideoSetupRow key={part.id} part={part} at={at} run={runs[part.id]} error={errors[part.id]} />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-[var(--border)] px-5 py-3">
        {needsHomebrew ? (
          <button
            type="button"
            onClick={() => BrowserOpenURL(HOMEBREW_URL)}
            className="mr-auto text-left text-[11px] text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
          >
            Install Homebrew from brew.sh, then try again
          </button>
        ) : (
          <span className="mr-auto text-[11px] text-[var(--text-muted)]">
            {running ? "You can close this; it keeps going." : `A few minutes · the voice runs on ${at.name}`}
          </span>
        )}
        <button type="button" onClick={closeVideoSetup} className={BTN_QUIET}>
          {running ? "Hide" : "Not now"}
        </button>
        <button
          type="button"
          onClick={() => void installVideoSetup(computer)}
          disabled={running || queue.length === 0}
          className={PRIMARY_BTN}
        >
          {label}
        </button>
      </div>
    </>
  );
}
