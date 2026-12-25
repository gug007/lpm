import { PencilIcon, RefreshIcon, StopIcon, TrashIcon } from "../../icons";
import { PlayIcon } from "../icons";
import { BTN_SECONDARY } from "../../ui/buttons";
import { Switch } from "../../ui/Switch";
import type { JobNext } from "../../../jobStanding";
import { HoverActionButton } from "./HoverActionButton";
import { JobRowNext } from "./JobRowNext";
import type { JobRowAction } from "./jobRowPreview";

const ACTION_LABEL: Record<JobRowAction, string> = { answer: "Answer", fix: "Fix", retry: "Retry" };

interface JobRowTrailingProps {
  label: string;
  valid: boolean;
  enabled: boolean;
  running: boolean;
  // A question asked without a key holds every run until it's answered.
  held: boolean;
  // Every project a run would start in waits for an answer, or for the copy its
  // last run left there to be removed.
  onHold: boolean;
  // Every run it has going was asked to stop.
  stopping: boolean;
  removable: boolean;
  switchable: boolean;
  // What the row is waiting on the user for, as a button that stays put.
  action: JobRowAction | null;
  next: JobNext | null;
  onAnswer: () => void;
  onRunNow: () => void;
  onStop: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onToggleEnabled: (enabled: boolean) => void;
}

// The row's right-hand column: what the row waits on you for (Answer, Fix,
// Retry), only on the rows that wait, then two slots every row keeps at the same
// width so their edges line up down the list: when it runs next (or Manual), and
// its on/off switch. Hovering swaps the run time for the row's buttons. In a
// narrow list neither slot is kept: the run time is under the row's text, and
// the buttons lie over the end of it.
export function JobRowTrailing({
  label,
  valid,
  enabled,
  running,
  held,
  onHold,
  stopping,
  removable,
  switchable,
  action,
  next,
  onAnswer,
  onRunNow,
  onStop,
  onEdit,
  onRemove,
  onToggleEnabled,
}: JobRowTrailingProps) {
  const onAction = { answer: onAnswer, fix: onEdit, retry: onRunNow };
  const blocked = held
    ? "Answer or skip its question first"
    : onHold
      ? "Remove the last run's copy first"
      : undefined;
  return (
    <span className="relative flex shrink-0 items-center gap-3 self-center @max-[40rem]:self-stretch">
      {action !== null && (
        <button
          type="button"
          title={action === "retry" ? blocked : undefined}
          disabled={action === "retry" && blocked !== undefined}
          onClick={onAction[action]}
          className={`${BTN_SECONDARY} flex items-center gap-1.5 whitespace-nowrap [&>svg]:h-3 [&>svg]:w-3`}
        >
          {action === "retry" && <RefreshIcon />}
          {ACTION_LABEL[action]}
        </button>
      )}

      <span className="flex h-[30px] w-[156px] items-center justify-end @max-[40rem]:pointer-events-none @max-[40rem]:absolute @max-[40rem]:inset-y-0 @max-[40rem]:right-full @max-[40rem]:h-auto @max-[40rem]:w-auto">
        <span className="whitespace-nowrap text-[12px] group-focus-within:hidden group-hover:hidden @max-[40rem]:hidden">
          {next && <JobRowNext next={next} />}
        </span>
        <span className="hidden items-center gap-1 group-focus-within:flex group-hover:flex @max-[40rem]:h-full @max-[40rem]:bg-[linear-gradient(to_right,transparent,var(--bg-secondary)_24px)] @max-[40rem]:pl-8 @max-[40rem]:pr-3 [&>button]:pointer-events-auto">
          {valid &&
            (running ? (
              <HoverActionButton label="Stop run" title="Stop" danger disabled={stopping} onClick={onStop}>
                <StopIcon />
              </HoverActionButton>
            ) : (
              enabled &&
              action !== "retry" && (
                <HoverActionButton
                  label="Run now"
                  title={blocked}
                  disabled={blocked !== undefined}
                  onClick={onRunNow}
                >
                  <PlayIcon />
                </HoverActionButton>
              )
            ))}
          <HoverActionButton label="Edit automation" title="Edit" onClick={onEdit}>
            <PencilIcon size={13} />
          </HoverActionButton>
          {removable && (
            <HoverActionButton label="Remove automation" title="Remove" danger onClick={onRemove}>
              <TrashIcon size={13} />
            </HoverActionButton>
          )}
        </span>
      </span>

      <span className={`flex w-[38px] justify-end ${switchable ? "" : "@max-[40rem]:hidden"}`}>
        {switchable && (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={label}
            title={enabled ? "Turn off" : "Turn on"}
            onClick={() => onToggleEnabled(!enabled)}
            className="-m-1 flex rounded-full p-1"
          >
            <Switch checked={enabled} />
          </button>
        )}
      </span>
    </span>
  );
}
