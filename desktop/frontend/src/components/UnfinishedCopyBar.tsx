import { RefreshCw } from "lucide-react";
import { showSetUp } from "../firstSyncOf";
import { followResume, followStop, type FollowState } from "../followApi";
import { toast } from "../notifications/toast";
import { noAnswerReason } from "../peer/noAnswer";
import { BarButton } from "./BarButton";
import { ProjectBar } from "./ProjectBar";
import { SyncGlyph } from "./SyncGlyph";

/** The bar above a synced copy whose first sync isn't through. Not all of the
 *  project is here, which it says for as long as that is so. */
export function UnfinishedCopyBar({ follow, macName }: { follow: FollowState; macName: string }) {
  const fail = (err: unknown) => toast.error(String(err));
  const stopped = Boolean(follow.paused);
  const waiting = !stopped && Boolean(follow.lastError);

  return (
    <ProjectBar>
      <SyncGlyph follow={follow} />
      <span className="min-w-0 flex-1 leading-[1.45] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
        {stopped ? (
          <>
            <span className="text-[var(--accent-amber-text)]">Not finished, so files are missing.</span>{" "}
            {noAnswerReason(follow.paused, macName)}
          </>
        ) : waiting ? (
          <>
            <span className="text-[var(--accent-amber-text)]">Waiting for {macName}.</span> The rest of the project
            comes once it&apos;s connected.
          </>
        ) : (
          <>Still arriving from {macName}. Not all files are here yet.</>
        )}
      </span>
      {stopped ? (
        <BarButton icon={<RefreshCw size={11} />} onClick={() => void followResume(follow.project).catch(fail)}>
          Try again
        </BarButton>
      ) : (
        <BarButton onClick={() => showSetUp(follow)}>Show progress</BarButton>
      )}
      <BarButton onClick={() => void followStop(follow.project).catch(fail)}>
        {stopped ? "Remove copy" : "Cancel sync"}
      </BarButton>
    </ProjectBar>
  );
}
