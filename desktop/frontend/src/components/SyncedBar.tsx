import { useEffect, useState } from "react";
import { toast } from "../notifications/toast";
import { Play, RefreshCw } from "lucide-react";
import { BarButton } from "./BarButton";
import { ProjectBar } from "./ProjectBar";
import { RemoveSyncedCopyDialog } from "./RemoveSyncedCopyDialog";
import { SyncGlyph } from "./SyncGlyph";
import { UnfinishedCopyBar } from "./UnfinishedCopyBar";
import { followPause, followResume, followStop, isUnfinished, type FollowState } from "../followApi";
import { freshText, stuckText } from "../followStatus";
import { SyncedEditsNote } from "./SyncedEditsNote";

// Relative time only needs to be roughly right, and the row re-renders on every
// real sync anyway; this keeps it honest in between.
const TICK_MS = 15_000;

interface SyncedBarProps {
  follow: FollowState;
  macName: string;
}

// One quiet row above a synced project, saying what this folder is: a mirror of
// another Mac, kept current, for running and testing here. Deliberately not a card
// — it sits under the header without competing with the terminal for attention.
export function SyncedBar({ follow, macName }: SyncedBarProps) {
  useTick(TICK_MS);
  const [removing, setRemoving] = useState(false);
  if (isUnfinished(follow)) return <UnfinishedCopyBar follow={follow} macName={macName} />;

  const fail = (err: unknown) => toast.error(String(err));
  const paused = Boolean(follow.paused);
  // A fault clears itself on a retry the user should not have to wait out: resuming
  // resets the backoff, so offering it as "Retry" is the same door, better named.
  const stuck = !paused && Boolean(follow.lastError) && !follow.syncing;

  const late = stuckText(follow);

  return (
    <ProjectBar>
      <SyncGlyph follow={follow} />

      <span className="min-w-0 truncate text-[var(--text-secondary)]">
        {paused ? (
          <>
            <span className="text-[var(--accent-amber)]">Sync paused</span>
            <Dot />
            {follow.paused}
          </>
        ) : (
          <>
            Mirror of <span className="text-[var(--text-primary)]">{macName}</span>
            {follow.lastBranch && (
              <>
                <Dot />
                <span className="font-mono">{follow.lastBranch}</span>
              </>
            )}
            <Dot />
            {follow.syncing ? (
              "syncing now"
            ) : follow.lastError ? (
              <>
                <span className="text-[var(--text-primary)]">{late.age}</span>
                <Dot />
                {late.reason}
              </>
            ) : (
              freshText(follow)
            )}
          </>
        )}
      </span>
      {!paused && !follow.lastError && (
        <span className="-ml-2.5 flex shrink-0 items-center">
          <Dot />
          <SyncedEditsNote macName={macName} />
        </span>
      )}
      <span className="flex-1" />

      {stuck && (
        <BarButton
          icon={<RefreshCw size={11} />}
          onClick={() => void followResume(follow.project).catch(fail)}
        >
          Retry now
        </BarButton>
      )}
      {paused ? (
        <BarButton icon={<Play size={11} />} onClick={() => void followResume(follow.project).catch(fail)}>
          Resume
        </BarButton>
      ) : (
        <BarButton onClick={() => void followPause(follow.project).catch(fail)}>Pause</BarButton>
      )}
      <BarButton onClick={() => void followStop(follow.project).catch(fail)}>Stop syncing</BarButton>
      <BarButton onClick={() => setRemoving(true)}>Remove copy</BarButton>

      <RemoveSyncedCopyDialog
        open={removing}
        project={follow.project}
        macName={macName}
        onClose={() => setRemoving(false)}
      />
    </ProjectBar>
  );
}

function Dot() {
  return <span className="mx-1.5 text-[var(--text-muted)]">·</span>;
}

function useTick(everyMs: number): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
}
