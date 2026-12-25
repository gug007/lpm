import { TriangleAlert } from "lucide-react";
import { originMarkTitle } from "../../originStatus";
import { useGitRequest } from "../../store/gitRequest";
import type { ProjectInfo } from "../../types";
import { choiceClass } from "./boardChoice";

/** What a finished card stuck on a merge conflict needs, and the window that
 *  settles it, the one the sidebar opens. */
export function BoardLaneConflict({ project }: { project: ProjectInfo }) {
  return (
    <>
      <div role="status" className="flex min-w-0 basis-full items-start gap-1.5 text-[11px]">
        <TriangleAlert size={11} className="mt-[3px] shrink-0 text-[var(--accent-amber)]" aria-hidden />
        <div className="min-w-0 flex-1 leading-snug">
          <div className="font-medium text-[var(--text-primary)]">Merge conflict</div>
          <div className="text-[var(--text-muted)]">{originMarkTitle({ kind: "conflict" }, "")}</div>
        </div>
      </div>
      <button
        type="button"
        className={choiceClass(true)}
        onClick={() => useGitRequest.getState().ask({ name: project.name, path: project.root, kind: "merge" })}
      >
        Resolve
      </button>
    </>
  );
}
