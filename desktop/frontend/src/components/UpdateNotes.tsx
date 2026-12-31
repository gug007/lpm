import { useEffect } from "react";
import { loadReleaseNotes, useReleaseNotesBetween } from "../store/releaseNotes";

interface UpdateNotesProps {
  since: string;
  until: string;
  onOpenPage: () => void;
  /** The notes arrived, or didn't, which changes how tall this is. */
  onResize: () => void;
}

/** What the update brought, unfolded in the toast that tells of it. */
export function UpdateNotes({ since, until, onOpenPage, onResize }: UpdateNotesProps) {
  const entry = useReleaseNotesBetween(since, until);
  const status = entry?.status;
  const releases = entry?.status === "ready" ? entry.releases.filter((r) => r.notes) : [];

  useEffect(() => loadReleaseNotes(since, until), [since, until]);
  useEffect(onResize, [status, onResize]);

  return (
    <div className="ml-[var(--toast-indent)] mr-2 flex flex-col items-start gap-1.5 text-[12.5px] leading-normal">
      {releases.length > 0 ? (
        <div className="flex max-h-56 select-text flex-col gap-2 overflow-y-auto text-pretty">
          {releases.map((release) => (
            <div key={release.version}>
              {releases.length > 1 && <div className="font-medium tabular-nums">{release.version}</div>}
              <p className="whitespace-pre-line">{release.notes}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[var(--text-muted)]">
          {status === "error"
            ? "Couldn't load the release notes."
            : status === "ready"
              ? "No release notes for this update."
              : "Loading release notes…"}
        </p>
      )}
      <button type="button" className="toast-button -ml-2" onClick={onOpenPage}>
        Open on GitHub
      </button>
    </div>
  );
}
