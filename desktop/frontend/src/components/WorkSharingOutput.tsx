import { useSecondsClock } from "../hooks/useSecondsClock";
import { useWorkOutput } from "../hooks/useWorkOutput";
import type { WorkOutput } from "../workOutput";
import { computerName, type SharingComputer, type ShownRun } from "../workSharing";
import { copyText } from "./files/fileActions";
import { XIcon } from "./icons";
import { clock } from "./mediaPreview";
import { BTN_SECONDARY_SM, ICON_ACTION } from "./ui/buttons";
import { WorkSharingOutputText } from "./WorkSharingOutputText";

function outcome(ended: NonNullable<WorkOutput["ended"]>): string {
  const time = clock(ended.ranMs / 1000);
  if (ended.code === null) return `stopped after ${time}`;
  return ended.code === 0 ? `done in ${time}` : `failed after ${time}`;
}

// What a command in the menu printed, beside it, while it runs and after.
export function WorkSharingOutput({
  projectName,
  shown: { id, command, on },
  computers,
  readAt,
  onClose,
}: {
  projectName: string;
  shown: ShownRun;
  computers: SharingComputer[];
  readAt: number;
  onClose: () => void;
}) {
  // It may have started over on another one since.
  const runner = computers.find((c) => c.running.some((r) => r.id === id));
  const running = runner?.running.find((r) => r.id === id);
  const since = Math.max(0, useSecondsClock(!running) - readAt);
  const output = useWorkOutput(projectName, id, readAt);
  const text = output?.text ?? "";
  const ended = running ? null : output?.ended;

  let how = "";
  if (running) how = clock((running.ranMs + since) / 1000);
  else if (ended) how = outcome(ended);

  let empty = "What it printed isn't kept any more.";
  if (output === undefined) empty = "";
  else if (running) empty = "Nothing to show yet. A command run in a terminal prints there instead.";
  else if (output) empty = "Nothing to show. A command run in a terminal prints there instead.";

  return (
    <section
      aria-label={`Output of ${command}`}
      className="flex h-full max-h-[inherit] min-h-[inherit] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] text-left shadow-xl"
    >
      <div className="flex shrink-0 items-center gap-2 py-2.5 pl-3.5 pr-2">
        <div className="min-w-0 flex-1">
          <h2 title={command} className="truncate text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">
            {command}
          </h2>
          <p
            className={`truncate text-[11px] leading-[15px] tabular-nums ${
              ended?.code ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"
            }`}
          >
            {[runner?.name ?? computerName(on, computers), how].filter(Boolean).join(", ")}
          </p>
        </div>
        <button
          type="button"
          disabled={!text}
          onClick={() => void copyText(text, "Output copied")}
          className={BTN_SECONDARY_SM}
        >
          Copy
        </button>
        <button type="button" aria-label="Close the output" title="Close the output" onClick={onClose} className={ICON_ACTION}>
          <XIcon />
        </button>
      </div>
      <div className="mx-2.5 mb-2.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--terminal-bg)]">
        {text.trim() ? (
          <WorkSharingOutputText text={text} label={`What ${command} printed`} />
        ) : (
          <p className="px-[11px] py-[9px] text-[12px] leading-[17px] text-[var(--text-muted)]">{empty}</p>
        )}
      </div>
    </section>
  );
}
