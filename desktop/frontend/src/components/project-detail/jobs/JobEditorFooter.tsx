import { useMemo } from "react";
import type { JobDraft, JobInfo } from "../../../jobsFormat";
import { draftToSchedule } from "../../../jobsScheduleDraft";
import { describeFirstRun } from "../../../jobsFirstRun";
import { JobOffNote } from "./JobOffNote";
import { mailMissing } from "../../../jobsMail";
import { enterHint } from "../../../shortcutHints";
import { forgeWords } from "../../../gitForge";
import { useJobMailAccounts } from "./useJobMailAccounts";
import type { ForgeTrouble } from "./useEventForge";
import type { JobComputer } from "./useJobComputer";

interface JobEditorFooterProps {
  draft: JobDraft;
  /** The job being edited, as saved; absent for a new one. */
  saved?: JobInfo;
  // The computer that runs it: its clock, and the accounts that can start it.
  computer: JobComputer;
  // What keeps GitHub or GitLab from telling it to start.
  forge?: ForgeTrouble | null;
  // For one that is off, the way to have saving turn it on.
  onTurnOn?: () => void;
  // What still blocks saving, once the user has started editing.
  hint: string | null;
  saving: boolean;
  imagesPending: boolean;
  canSave: boolean;
  onSave: () => void;
  onDelete?: () => void;
}

export function JobEditorFooter({
  draft,
  saved,
  computer,
  forge,
  onTurnOn,
  hint,
  saving,
  imagesPending,
  canSave,
  onSave,
  onDelete,
}: JobEditorFooterProps) {
  const isEditing = saved !== undefined;
  const run = useMemo(
    () =>
      describeFirstRun(
        draftToSchedule(draft),
        saved ? "Next run" : "First run",
        new Date(),
        saved,
        computer.clock?.zone,
      ),
    [draft, saved, computer.clock],
  );
  const mail = mailMissing(draft, useJobMailAccounts(computer));
  const waitsFor = mail ? `Once ${mail} is connected` : forge ? forgeWait(forge) : null;
  const busy = imagesPending || saving;

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-[var(--border)] px-6 py-4">
      <div className="min-w-0">
        {hint ? (
          <p className="truncate text-[12px] text-[var(--text-muted)]">{hint}</p>
        ) : onTurnOn ? (
          <JobOffNote run={run} onTurnOn={onTurnOn} />
        ) : (
          run && (
            <>
              <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                {run.first}
              </p>
              {waitsFor && (
                <p className="truncate text-[12px] text-[var(--accent-amber-text)]">{waitsFor}</p>
              )}
              {run.then && (
                <p className="truncate text-[12px] text-[var(--text-muted)]">{run.then}</p>
              )}
            </>
          )
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={saving}
            className="rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--accent-red)] transition-colors hover:bg-[var(--accent-red)]/10 disabled:opacity-40"
          >
            Delete
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={!canSave}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
        >
          {imagesPending
            ? "Attaching images…"
            : saving
              ? isEditing
                ? "Saving…"
                : "Creating…"
              : isEditing
                ? "Save changes"
                : "Create automation"}
          {!busy && (
            <kbd className="font-sans text-[11px] font-normal opacity-70">
              {enterHint({ meta: true })}
            </kbd>
          )}
        </button>
      </div>
    </footer>
  );
}

function forgeWait({ host, problem }: ForgeTrouble): string {
  const { site, cliName } = forgeWords(host.kind);
  return problem === "noCli" ? `Once the ${cliName} is installed` : `Once ${site} is signed in`;
}
