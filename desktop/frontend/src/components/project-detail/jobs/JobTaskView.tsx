import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "../../../notifications/toast";
import {
  DeleteJobHistory,
  JobHistory,
  SendJobFollowup,
} from "../../../../bridge/commands";
import { MessageMarkdown } from "../../MessageMarkdown";
import { TTSSpeedMenu } from "../../TTSSpeedMenu";
import { useTTSStore } from "../../../store/tts";
import { useSettingsStore } from "../../../store/settings";
import {
  markdownToSpeech,
  speakingLineAt,
  speechBlocks,
} from "../../../tts/markdownToSpeech";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import type { ContentZoom } from "../../../hooks/useContentZoom";
import { JobAskCard } from "./JobAskCard";
import { JobCommandOutput } from "./JobCommandOutput";
import { JobMessageBubble } from "./JobMessageBubble";
import { JobOtherRunBanner } from "./JobOtherRunBanner";
import { JobReplyUnderWay } from "./JobReplyUnderWay";
import { otherRunReplyHint } from "./otherRun";
import { JobCheckFailure, type JobCheckSend } from "./JobCheckFailure";
import { CopyMessageButton } from "./CopyMessageButton";
import { JobRunPageHeader } from "./JobRunPageHeader";
import { JobRunActions } from "./JobRunActions";
import { JobStopButton } from "./JobStopButton";
import { useFollowBottom } from "./useFollowBottom";
import { useReplyUnderWay } from "./useReplyUnderWay";
import { useThreadSeen } from "./useThreadSeen";
import { TrashIcon } from "../../icons";
import { ComposerSendButton } from "../../ComposerSendButton";
import { relativeAgo } from "../../../relativeTime";
import { useNow } from "../../../hooks/useNow";
import { RowSelect } from "./RowSelect";
import { InputComposer } from "../../InputComposer";
import { useAppStore } from "../../../store/app";
import { displayNameForProjectName } from "../../ProjectNameDisplay";
import { effortsFor, modelOptions } from "../../../agentModelOptions";
import {
  composerValueToText,
  EMPTY_COMPOSER,
  type ComposerValue,
} from "../../../composerValue";
import {
  formatCost,
  formatDuration,
  groupJobThreads,
  isThreadWaiting,
  jobEntryLabel,
  jobEntryTone,
  jobThreadTail,
  stripCitationMarkers,
  TONE_DOT_CLASS,
  type JobHistoryEntry,
} from "../../../jobsFormat";
import { isImeComposing } from "../../../imeComposing";
import { isCommandOutput } from "../../../jobCommandLog";
import type { JobHere } from "../../../jobLiveRuns";
import { jobCheckAgent, jobCheckFailed, jobCheckPrompt } from "../../../jobCheck";

interface JobTaskViewProps {
  project: string;
  job: JobHere;
  // The `at` of the run entry whose conversation this page shows.
  rootAt: number;
  refreshKey: number;
  // Reader zoom, shared with the rest of the Automations section.
  zoom: ContentZoom;
  onBack: () => void;
  onStop: () => void;
  // Start the automation again in this project and open the new run.
  onRunAgain: () => Promise<void>;
  // Open the run going now, when it isn't part of this conversation: its own
  // page, or the conversation of the run entry it's a reply in.
  onWatch: (rootAt?: number) => void;
  onChanged: () => void;
  onOpenCopy: (project: string) => void;
  // Marks the job read up to an entry; absent while the page can't be seen.
  onSeenUpTo?: (at: number) => void;
}

// One run of a scheduled job as its own page: the run's output, the
// conversation that grew out of it, and the reply box to continue it.
export function JobTaskView({
  project,
  job,
  rootAt,
  refreshKey,
  zoom,
  onBack,
  onStop,
  onRunAgain,
  onWatch,
  onChanged,
  onOpenCopy,
  onSeenUpTo,
}: JobTaskViewProps) {
  const [reload, setReload] = useState(0);
  const wanted = `${refreshKey}.${reload}`;
  // The history, and which refresh it was read for.
  const [history, setHistory] = useState<{ of: string; entries: JobHistoryEntry[] } | null>(null);
  const entries = history?.entries ?? null;
  const [draft, setDraft] = useState<ComposerValue>(EMPTY_COMPOSER);
  // The composer is uncontrolled (its defaultValue is a mount-only seed), so a
  // sent reply is cleared by remounting it empty.
  const [composerSession, setComposerSession] = useState(0);
  // "agent|model", seeded from the job so a reply runs like the job by default.
  const [pick, setPick] = useState(`${job.agent ?? ""}|${job.model ?? ""}`);
  const [effort, setEffort] = useState(job.effort ?? "");
  const [sendError, setSendError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ at: number; whole: boolean } | null>(null);
  const [removeCopy, setRemoveCopy] = useState(false);
  const page = useFollowBottom(zoom.surfaceRef);
  const scrolledOnce = useRef(false);
  const now = useNow(job.running === true);
  // AI-edit and prompt history both belong to the project the job runs in.
  const projectRoot = useAppStore(
    (s) => s.projects.find((p) => p.name === project)?.root,
  );
  const composerHistory = {
    terminalId: project,
    projectName: project,
    terminalLabel: project,
  };

  useEffect(() => {
    let cancelled = false;
    JobHistory(project, job.id)
      .then((rows) => {
        if (!cancelled) setHistory({ of: wanted, entries: (rows as JobHistoryEntry[]) ?? [] });
      })
      .catch(() => {
        if (!cancelled) setHistory({ of: wanted, entries: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [project, job.id, wanted]);

  const threads = useMemo(() => groupJobThreads(entries ?? []), [entries]);
  const thread = threads.find((t) => t.root.at === rootAt);
  const replies = thread?.replies ?? [];
  useThreadSeen(thread, onSeenUpTo);
  const { reply: underWay, ours, noteSent } = useReplyUnderWay(thread, job, history?.of === wanted);
  const otherRun = thread !== undefined && job.running === true && !ours;

  // The conversation is gone — removed, or scrolled off the history cap.
  useEffect(() => {
    if (entries !== null && !thread) onBack();
  }, [entries, thread, onBack]);

  useEffect(() => {
    if (entries === null) return;
    const el = page.scrollRef.current;
    if (!el) return;
    if (!scrolledOnce.current || page.nearBottom.current) {
      scrolledOnce.current = true;
      el.scrollTop = el.scrollHeight;
    }
  }, [entries, underWay !== null]);

  const [agent, model] = pick.split("|");
  const efforts = effortsFor(agent, model);
  const locked = job.running === true || underWay !== null;
  // Every conversation of an AI prompt job stays continuable: a Claude session
  // resumes, anything else continues from the condensed transcript.
  const canReply = job.valid && job.runKind === "prompt";
  // Sending mid-save would drop an attachment that isn't on disk yet.
  const canSend = draft.text.trim() !== "" && !draft.pending && !locked;

  // Whether the message is on its way to the agent.
  const reply = async (message: string): Promise<boolean> => {
    if (!thread) return false;
    setSendError(null);
    const follows = jobThreadTail(thread).at;
    try {
      await SendJobFollowup(
        project,
        job.id,
        follows,
        message,
        agent,
        model,
        effort,
      );
      noteSent({ text: message, follows });
      return true;
    } catch (err) {
      setSendError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const send = async () => {
    if (!canSend) return;
    const message = composerValueToText(draft);
    // Only a send that landed clears the field — a failed one keeps the text
    // so it can be retried.
    if (!message || !(await reply(message))) return;
    setDraft(EMPTY_COMPOSER);
    setComposerSession((n) => n + 1);
  };

  // A failed check goes back to the agent while it's the last word: once
  // something followed it, what it said may no longer be so.
  const checkSend = (entry: JobHistoryEntry) =>
    canReply && !underWay && thread && jobThreadTail(thread).at === entry.at
      ? {
          agent: jobCheckAgent(agent, job.host !== undefined),
          disabled: locked,
          onSend: () => reply(jobCheckPrompt(entry)),
        }
      : undefined;

  // A question the conversation is waiting on: its card answers it, and a
  // plain reply answers it in the user's own words.
  const waiting = thread ? isThreadWaiting(thread) : false;
  // The answer's own job-status event refreshes the page; this only keeps the
  // run's progress on show until the resumed turn lands.
  const answered = () => {
    if (thread && !underWay) noteSent({ text: "", follows: jobThreadTail(thread).at });
  };
  const watch = () => {
    const follows = job.run?.follows;
    const conversation = threads.find((t) => [t.root, ...t.replies].some((e) => e.at === follows));
    onWatch(conversation?.root.at);
  };

  // The copy this conversation worked in, offered for removal with the run.
  const threadCopy = thread
    ? [thread.root, ...thread.replies].find((e) => e.copy)?.copy
    : undefined;
  const threadCopyName = useAppStore((s) =>
    threadCopy ? displayNameForProjectName(threadCopy, s.projects) : "",
  );

  const removeConfirmed = async () => {
    if (!removing) return;
    const { at, whole } = removing;
    const alsoCopy = whole && removeCopy && !!threadCopy;
    setRemoving(null);
    try {
      await DeleteJobHistory(project, job.id, at, whole, alsoCopy);
      onChanged();
      if (whole) onBack();
      else setReload((n) => n + 1);
    } catch (err) {
      // Nothing was removed — stay on the page and say why.
      toast.error(err instanceof Error ? err.message : String(err));
      onChanged();
      setReload((n) => n + 1);
    }
  };

  const root = thread?.root;
  const meta = root
    ? [project, jobEntryLabel(root), root.startedBy, relativeAgo(root.at)].filter(Boolean).join(" · ")
    : project;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <JobRunPageHeader job={job} meta={meta} zoom={zoom} onBack={onBack}>
        {underWay && <JobStopButton onStop={onStop} disabled={job.run?.stopping} />}
        {thread && !underWay && (
          <JobRunActions project={project} job={job} threads={threads} thread={thread} onRunAgain={onRunAgain} />
        )}
        <button
          type="button"
          onClick={() => {
            setRemoveCopy(false);
            setRemoving({ at: rootAt, whole: true });
          }}
          disabled={locked}
          title="Remove this run"
          aria-label="Remove this run"
          className="flex shrink-0 items-center rounded-md p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red)] disabled:opacity-40"
        >
          <TrashIcon size={13} />
        </button>
      </JobRunPageHeader>
      {otherRun && <JobOtherRunBanner job={job} onWatch={watch} />}

      <div
        ref={page.ref}
        onScroll={page.onScroll}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-4 pt-5"
      >
        {!thread ? (
          <p className="py-10 text-center text-[12px] text-[var(--text-muted)]">
            Loading…
          </p>
        ) : (
          <div style={{ zoom: zoom.zoom }}>
            <EntryBody
              entry={thread.root}
              project={project}
              job={job}
              onAnswered={answered}
              onOpenCopy={onOpenCopy}
              onOpenProject={() => onOpenCopy(project)}
              checkSend={checkSend(thread.root)}
              first
            />
            {replies.map((entry, i) => (
              <EntryBody
                key={`${entry.at}-${i}`}
                entry={entry}
                project={project}
                job={job}
                onAnswered={answered}
                onOpenCopy={onOpenCopy}
                onOpenProject={() => onOpenCopy(project)}
                checkSend={checkSend(entry)}
                onRemove={
                  locked ? undefined : () => setRemoving({ at: entry.at, whole: false })
                }
              />
            ))}
            {underWay && (
              <JobReplyUnderWay
                project={project}
                job={job}
                text={underWay.text}
                now={now}
                onStop={onStop}
                onAnswered={answered}
                onGrow={page.follow}
              />
            )}
          </div>
        )}
      </div>

      {canReply && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          // The composer is a contenteditable, not a textarea in a form: plain
          // Enter would insert a line break, so submit on it here (the composer
          // itself keeps Shift+Enter for newlines). Scoped to the field so Enter
          // still activates a focused footer control.
          onKeyDown={(e) => {
            if (
              e.key !== "Enter" ||
              e.shiftKey ||
              isImeComposing(e) ||
              !(e.target as HTMLElement).isContentEditable
            )
              return;
            e.preventDefault();
            void send();
          }}
          className={`pb-5 pt-2 ${locked ? "opacity-60" : ""}`}
        >
          <InputComposer
            key={composerSession}
            defaultValue={draft}
            onChange={(value) => {
              setDraft(value);
              setSendError(null);
            }}
            placeholder={
              otherRun
                ? otherRunReplyHint(job)
                : locked
                  ? "Waiting for the run to finish…"
                  : waiting
                    ? "Answer above, or reply in your own words…"
                    : "Reply…"
            }
            disabled={locked}
            history={composerHistory}
            aiCwd={projectRoot}
            footer={
              <>
                <RowSelect
                  value={pick}
                  onChange={(v) => {
                    setPick(v);
                    const [nextAgent, nextModel] = v.split("|");
                    const nextEfforts = effortsFor(nextAgent, nextModel);
                    if (!nextEfforts.some((e) => e.value === effort)) setEffort("");
                  }}
                  options={modelOptions()}
                />
                {efforts.length > 0 && (
                  <RowSelect value={effort} onChange={setEffort} options={efforts} />
                )}
                <span className="min-w-0 flex-1" />
                <ComposerSendButton type="submit" disabled={!canSend} label="Send reply" />
              </>
            }
          />
          {sendError && (
            <p className="mt-1.5 px-1 text-[11px] text-[var(--accent-red)]">{sendError}</p>
          )}
        </form>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={removing?.whole ? "Remove this run?" : "Remove this message?"}
        body={
          removing?.whole ? (
            <>
              The run and its replies are removed from this automation's history. This
              cannot be undone.
              {threadCopy && (
                <label className="mt-3 flex cursor-pointer items-center gap-1.5 text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={removeCopy}
                    onChange={(e) => setRemoveCopy(e.target.checked)}
                    className="accent-[var(--accent-blue)] h-3 w-3"
                  />
                  Also remove {threadCopyName}, the copy it worked in
                </label>
              )}
            </>
          ) : (
            "The message is removed from this automation's history. This cannot be undone."
          )
        }
        confirmLabel="Remove"
        variant="destructive"
        onCancel={() => setRemoving(null)}
        onConfirm={() => void removeConfirmed()}
      />
    </div>
  );
}

function EntryHeader({
  entry,
  onOpenCopy,
  onOpenProject,
  onRemove,
  quiet,
}: {
  entry: JobHistoryEntry;
  onOpenCopy: (project: string) => void;
  // Jump to the project a non-copy run worked in — the path to reviewing what
  // a full-access run just changed.
  onOpenProject?: () => void;
  onRemove?: () => void;
  // A reply that simply succeeded needs no status line — just a small
  // trailing meta under its message.
  quiet?: boolean;
}) {
  const copyName = useAppStore((s) =>
    entry.copy ? displayNameForProjectName(entry.copy, s.projects) : "",
  );
  const stats = [
    entry.ranOn ? `on ${entry.ranOn}` : "",
    entry.durationSecs !== undefined && entry.durationSecs > 0
      ? formatDuration(entry.durationSecs)
      : "",
    entry.costUsd !== undefined ? formatCost(entry.costUsd) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  if (quiet) {
    return (
      <div className="mt-1.5 flex items-center justify-end gap-2.5">
        {onOpenProject && !entry.copy && (
          <button
            type="button"
            onClick={onOpenProject}
            className="text-[11px] font-medium text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] focus-visible:opacity-100 group-hover:opacity-100"
          >
            Open project
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-[11px] font-medium text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--accent-red)] focus-visible:opacity-100 group-hover:opacity-100"
          >
            Remove
          </button>
        )}
        <span
          title={
            entry.compacted
              ? "The original conversation ran out of room, so this reply continued in a fresh one seeded with a condensed history."
              : new Date(entry.at * 1000).toLocaleString()
          }
          className="text-[11px] tabular-nums text-[var(--text-muted)]"
        >
          {[stats, entry.compacted ? "Condensed" : "", relativeAgo(entry.at)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
    );
  }

  return (
    <div className="group flex items-center gap-2.5">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT_CLASS[jobEntryTone(entry)]}`}
      />
      <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--text-secondary)]">
        {jobEntryLabel(entry)}
        {(entry.count ?? 1) > 1 && ` × ${entry.count}`}
        {entry.copy && (
          <>
            {" in "}
            <button
              type="button"
              onClick={() => onOpenCopy(entry.copy as string)}
              className="font-medium text-[var(--accent-cyan)] hover:underline"
            >
              {copyName}
            </button>
          </>
        )}
      </span>
      {stats && (
        <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
          {stats}
        </span>
      )}
      {entry.compacted && (
        <span
          title="The original conversation ran out of room, so this reply continued in a fresh one seeded with a condensed history."
          className="shrink-0 text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]"
        >
          Condensed
        </span>
      )}
      {entry.result === "completed" && !entry.copy && onOpenProject && (
        <button
          type="button"
          onClick={onOpenProject}
          className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--text-primary)] focus-visible:opacity-100 group-hover:opacity-100"
        >
          Open project
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--accent-red)] focus-visible:opacity-100 group-hover:opacity-100"
        >
          Remove
        </button>
      )}
      <span
        title={new Date(entry.at * 1000).toLocaleString()}
        className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]"
      >
        {relativeAgo(entry.at)}
      </span>
    </div>
  );
}

/// The message body plus its actions. The block being spoken is tinted —
/// see `speakingLineAt` for why that is approximate rather than word-exact.
function EntryOutput({ text: raw }: { text: string }) {
  const text = useMemo(() => stripCitationMarkers(raw), [raw]);
  const startReading = useTTSStore((s) => s.startReading);
  const readingText = useTTSStore((s) => s.text);
  const status = useTTSStore((s) => s.status);
  const progress = useTTSStore((s) => s.progress);

  const spoken = useMemo(() => markdownToSpeech(text), [text]);
  const blocks = useMemo(() => speechBlocks(text), [text]);
  const reading = status !== "idle" && readingText === spoken;
  const speakingLine = reading ? speakingLineAt(blocks, progress / 100) : null;

  return (
    <div className="mt-2">
      <MessageMarkdown text={text} speakingLine={speakingLine} />
      {/* Actions on the message itself, in their own row under the body rather
          than in the hover meta row — that row is metadata about the run. */}
      <div className="mt-1.5 flex items-center gap-0.5">
        <CopyMessageButton text={text} />
        <ReadAloudButton spoken={spoken} reading={reading} onStart={startReading} />
      </div>
    </div>
  );
}

/// Doubles as stop while this message is the one being read, with the speed
/// picker alongside it for as long as it plays; hidden entirely until reading
/// is turned on in Settings.
function ReadAloudButton({
  spoken,
  reading,
  onStart,
}: {
  spoken: string;
  reading: boolean;
  onStart: (text: string) => Promise<void>;
}) {
  const enabled = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const stopReading = useTTSStore((s) => s.stopReading);
  const waiting = useTTSStore((s) => s.status === "loading");

  if (!enabled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => (reading ? stopReading() : void onStart(spoken))}
        title={reading ? "Stop reading" : "Read aloud"}
        aria-label={reading ? "Stop reading" : "Read aloud"}
        className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-secondary)] ${
          reading ? "text-[var(--accent-blue)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        {reading && waiting ? <WaitingGlyph /> : reading ? <StopGlyph /> : <SpeakerGlyph />}
      </button>
      {reading && (
        <TTSSpeedMenu className="rounded-md px-1.5 py-1 text-[11px] font-medium tabular-nums text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] data-[open=true]:bg-[var(--bg-secondary)] data-[open=true]:text-[var(--text-primary)]" />
      )}
    </>
  );
}

function SpeakerGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function StopGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

/// Shown while the engine is producing audio — on a speed change that gap is
/// silence in the middle of a reading, which without this reads as a failure.
function WaitingGlyph() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      className="animate-spin"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

// One message in the conversation: the user's question (for replies), the
// status line, and the agent's full markdown output — this is the message's
// own page, so nothing is folded away.
function EntryBody({
  entry,
  project,
  job,
  onAnswered,
  onOpenCopy,
  onOpenProject,
  onRemove,
  checkSend,
  first,
}: {
  entry: JobHistoryEntry;
  project: string;
  job: JobHere;
  onAnswered: () => void;
  onOpenCopy: (project: string) => void;
  onOpenProject?: () => void;
  onRemove?: () => void;
  checkSend?: JobCheckSend;
  first?: boolean;
}) {
  // A reply that simply succeeded reads as chat — its answer speaks for
  // itself; the status line stays for the run itself and anything unusual.
  const checkFailed = jobCheckFailed(entry);
  const quiet = !first && entry.result === "completed" && !checkFailed;

  return (
    <div className={`group ${first ? "" : "mt-6"}`}>
      {entry.question && !entry.answerTo && (
        <JobMessageBubble text={entry.question} className="mb-2.5" />
      )}
      {!quiet && (
        <EntryHeader
          entry={entry}
          onOpenCopy={onOpenCopy}
          onOpenProject={onOpenProject}
          onRemove={onRemove}
        />
      )}
      {entry.output &&
        (isCommandOutput(job, entry) ? <JobCommandOutput raw={entry.output} /> : <EntryOutput text={entry.output} />)}
      {checkFailed && <JobCheckFailure entry={entry} send={checkSend} />}
      {entry.asks?.map((ask) => (
        <div key={ask.id} className="mt-3">
          <JobAskCard ask={ask} project={project} jobId={job.id} onAnswered={onAnswered} />
        </div>
      ))}
      {quiet && (
        <EntryHeader
          entry={entry}
          onOpenCopy={onOpenCopy}
          onOpenProject={onOpenProject}
          onRemove={onRemove}
          quiet
        />
      )}
    </div>
  );
}
