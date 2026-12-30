import type { ComponentProps } from "react";
import { Bell, BellOff, Lock, LockOpen } from "lucide-react";
import { RowSelect } from "./RowSelect";
import { JobRunsInMenu } from "./JobRunsInMenu";
import { JobMachinesMenu } from "./JobMachinesMenu";
import { JobSendToMenu } from "./JobSendToMenu";
import { JobMemoryToggle } from "./JobMemoryToggle";
import { JobAccountMenu } from "./JobAccountMenu";
import type { JobAccountDialog } from "./JobAccountDialogs";
import type { JobDraft } from "../../../jobsFormat";
import { isIssueEvent } from "../../../jobsEvents";
import { agentIgnoringReadOnly, everyProjectProblem } from "../../../jobRunProblems";
import { namesInShort } from "../../../namesInShort";
import type { ProjectOption } from "../../../projectOptions";
import {
  LPM_DESTINATION,
  canConnect,
  sendToReady,
  serviceLabel,
  splitSendTo,
} from "../../../sendTo";
import type { ConnectIntent } from "../../../sendToConnectors";
import { useSendToLinks } from "../../../hooks/useSendToLinks";
import { useJobAccount } from "../../../hooks/useJobAccount";

const ACCESS: { value: JobDraft["access"]; label: string; hint: string }[] = [
  {
    value: "full",
    label: "Full access",
    hint: "Edits files and runs commands on its own, with nobody there to approve.",
  },
  {
    value: "read",
    label: "Read only",
    hint: "Reads the project and reports back. It can't remember earlier runs, or change files unless the agent's own settings allow it.",
  },
];

const REPORT: { value: "every" | "found"; label: string }[] = [
  { value: "every", label: "Report every run" },
  { value: "found", label: "Only report findings" },
];

// Where the job runs, what an agent may do there, which of its runs get
// reported and where to, as buttons under the run box, with a note for anything
// about them that isn't obvious.
export function JobScopeRow({
  draft,
  patch,
  options,
  lockedScope,
  canDuplicate,
  skippedCopies,
  defaultAgent,
  onConnect,
  onAccountDialog,
  claude,
  machines,
  host,
  sendToOpen,
  runsInOpen,
  runsInFocused,
}: {
  draft: JobDraft;
  patch: (values: Partial<JobDraft>) => void;
  options: ProjectOption[];
  lockedScope?: string;
  canDuplicate: boolean;
  skippedCopies: string[];
  // The agent a run with none picked uses; null while that isn't known.
  defaultAgent: string | null;
  // Opens the dialog that links an outside service, or adds one of its chats,
  // without leaving the job.
  onConnect: (service: string, intent: ConnectIntent) => void;
  // Opens adding a Claude account, or signing in to one, over the editor.
  onAccountDialog: (dialog: JobAccountDialog) => void;
  // Whether a prompt run's agent is Claude Code, the one with accounts to pick.
  claude: boolean;
  // The machine the job runs on: a connected one's slug, or null for this one.
  host: string | null;
  // Starts with its Send to menu open.
  sendToOpen?: boolean;
  // Opens its Runs in menu each time this goes up.
  runsInOpen?: number;
  // Puts the focus on Runs in, for a copy that's mostly made to run elsewhere.
  runsInFocused?: boolean;
  // The computers the job runs on, where there is more than one to pick from.
  machines?: ComponentProps<typeof JobMachinesMenu>;
}) {
  const links = useSendToLinks(host);
  const unready = draft.sendTo.filter((id) => sendToReady(id, links) === false);
  const standalone = !draft.everyProject && draft.targets.length === 0;
  const jobAccount = useJobAccount(
    draft.claudeAccount,
    { targets: draft.targets, everyProject: draft.everyProject },
    host,
  );
  const account = draft.runMode === "prompt" && claude ? jobAccount : null;
  const signedOut = account?.signedOut ?? null;
  const unrestrained = agentIgnoringReadOnly(draft, defaultAgent);
  const notes = [
    skippedCopies.length > 0 &&
      `An automation that runs in more than one project skips copies — it won't run in ${namesInShort(skippedCopies)}.`,
    canDuplicate && draft.duplicateMode !== "none" && copyNote(draft),
    draft.runMode === "prompt" &&
      draft.quiet &&
      "A run that finds nothing leaves no trace: no notification and nothing in the automation's history.",
    draft.sendTo.length > 0 &&
      !draft.sendTo.includes(LPM_DESTINATION) &&
      "lpm won't notify you about this automation's runs, but they still land in its history.",
    account?.note,
  ].filter((n): n is string => Boolean(n));

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {draft.runMode === "prompt" && (
          <JobMemoryToggle
            value={draft.memory}
            readOnly={draft.access === "read"}
            onChange={(memory) => patch({ memory })}
          />
        )}
        {machines && <JobMachinesMenu {...machines} />}
        <JobRunsInMenu
          targets={draft.targets}
          onTargets={(targets) => patch({ targets, everyProject: false })}
          everyProject={draft.everyProject}
          onEveryProject={(everyProject) => patch({ targets: [], everyProject })}
          everyProjectProblem={everyProjectProblem(draft)}
          options={options}
          lockedScope={lockedScope}
          duplicateMode={draft.duplicateMode}
          onDuplicateMode={(duplicateMode) => patch({ duplicateMode })}
          canDuplicate={canDuplicate}
          startOpen={runsInOpen}
          startFocused={runsInFocused}
        />
        {account && (
          <JobAccountMenu
            account={account}
            value={draft.claudeAccount}
            standalone={standalone}
            host={host}
            onChange={(claudeAccount) => patch({ claudeAccount })}
            onAdd={() => onAccountDialog({ kind: "add" })}
          />
        )}
        {draft.runMode === "prompt" && (
          <RowSelect
            variant="pill"
            icon={draft.access === "read" ? <Lock size={13} /> : <LockOpen size={13} />}
            tone={unrestrained ? "warn" : "normal"}
            ariaLabel={`Access: ${draft.access === "read" ? "Read only" : "Full access"}`}
            value={draft.access}
            onChange={(v) => patch({ access: v as JobDraft["access"] })}
            options={ACCESS}
          />
        )}
        {draft.runMode === "prompt" && (
          <RowSelect
            variant="pill"
            icon={draft.quiet ? <BellOff size={13} /> : <Bell size={13} />}
            ariaLabel="Which runs to report"
            value={draft.quiet ? "found" : "every"}
            onChange={(v) => patch({ quiet: v === "found" })}
            options={REPORT}
          />
        )}
        <JobSendToMenu
          value={draft.sendTo}
          onChange={(sendTo) => patch({ sendTo })}
          links={links}
          onConnect={onConnect}
          startOpen={sendToOpen}
        />
      </div>
      {unrestrained && (
        <p role="status" className="px-1 text-[12px] leading-snug text-[var(--accent-amber-text)]">
          {unrestrained} always runs with full access, so it can't run read only.{" "}
          <button
            type="button"
            onClick={() => patch({ access: "full" })}
            className="font-medium text-[var(--accent-cyan-text)] hover:underline"
          >
            Use Full access
          </button>
        </p>
      )}
      {notes.map((note) => (
        <p key={note} className="px-1 text-[12px] leading-snug text-[var(--text-muted)]">
          {note}
        </p>
      ))}
      {signedOut && (
        <p className="px-1 text-[12px] leading-snug text-[var(--accent-amber-text)]">
          {signedOut.label} isn't signed in, so its runs can't start.{" "}
          <button
            type="button"
            onClick={() => onAccountDialog({ kind: "signIn", account: signedOut })}
            className="font-medium text-[var(--accent-cyan-text)] hover:underline"
          >
            Sign in
          </button>
        </p>
      )}
      {unready.map((id) => {
        const { service, key } = splitSendTo(id);
        const label = serviceLabel(service);
        const linked = links[service]?.connected;
        return (
          <p key={id} className="px-1 text-[12px] leading-snug text-[var(--accent-amber-text)]">
            {linked && key
              ? `“${key}” isn't one of your ${label} chats any more. `
              : `${label} isn't connected yet. `}
            {linked && key ? (
              <button
                type="button"
                onClick={() => patch({ sendTo: draft.sendTo.filter((x) => x !== id) })}
                className="font-medium text-[var(--accent-cyan-text)] hover:underline"
              >
                Stop sending there
              </button>
            ) : (
              canConnect(id) && (
                <button
                  type="button"
                  onClick={() => onConnect(service, "connect")}
                  className="font-medium text-[var(--accent-cyan-text)] hover:underline"
                >
                  Connect {label}
                </button>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

function copyNote(draft: JobDraft): string {
  const kind = draft.duplicateMode === "worktree" ? "worktree" : "copy";
  if (draft.scheduleKind === "event" && isIssueEvent(draft.eventOn)) {
    return `Each issue gets a ${kind} of its own, leaving the project untouched.`;
  }
  return `Each run works in a new ${kind}, leaving the project untouched. The next run waits until you've looked at the last one and removed it.`;
}
