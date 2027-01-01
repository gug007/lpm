import { LoaderCircle, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { BACK_SECONDS, useReadAloudControls } from "../hooks/useReadAloudControls";
import { Tooltip } from "./ui/Tooltip";

// A player's play or pause, back a few seconds and next paragraph.
export function ReadingTransport({
  iconSize,
  playClassName,
  buttonClassName,
}: {
  iconSize: number;
  playClassName: string;
  buttonClassName: string;
}) {
  const { loading, playing, duration, toggleLabel, toggleHint, togglePause, seekBack, lastPart, skipPart } =
    useReadAloudControls();
  const back = `Back ${BACK_SECONDS} seconds`;
  return (
    <>
      <Tooltip content={toggleHint}>
        <button
          type="button"
          aria-label={toggleLabel}
          onClick={togglePause}
          disabled={loading}
          className={`flex shrink-0 items-center justify-center rounded-full disabled:cursor-default disabled:hover:opacity-100 ${playClassName}`}
        >
          {loading ? (
            <LoaderCircle size={iconSize - 1} strokeWidth={2.5} aria-hidden="true" className="animate-spin" />
          ) : playing ? (
            <Pause size={iconSize - 3} fill="currentColor" aria-hidden="true" />
          ) : (
            <Play size={iconSize - 3} fill="currentColor" aria-hidden="true" className="translate-x-px" />
          )}
        </button>
      </Tooltip>
      <Tooltip content={back}>
        <button
          type="button"
          aria-label={back}
          onClick={seekBack}
          disabled={loading || duration === 0}
          className={buttonClassName}
        >
          <RotateCcw size={iconSize} aria-hidden="true" />
        </button>
      </Tooltip>
      <Tooltip content="Next paragraph">
        <button
          type="button"
          aria-label="Next paragraph"
          onClick={skipPart}
          disabled={loading || lastPart}
          className={buttonClassName}
        >
          <SkipForward size={iconSize} aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  );
}
