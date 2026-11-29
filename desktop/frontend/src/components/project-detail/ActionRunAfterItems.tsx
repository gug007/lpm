import { useRunAfterOptions } from "../../hooks/useRunAfterOptions";
import { toast } from "../../notifications/toast";
import { choicesText } from "../../runAfter/choices";
import { runWaited } from "../../runAfter/runner";
import type { RunAfterOption } from "../../runAfter/types";
import { startRunAfter, takeRunAfter, useRunAfterWait } from "../../store/runAfter";
import type { ActionInfo } from "../../types";
import { ClockIcon, PlayIcon, XIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ActionRunAfterSubmenu } from "./ActionRunAfterSubmenu";

// The top of an action's menu: "Run after ›", or while the action waits, what
// it waits for with Run now, Wait for something else and Don't run.
export function ActionRunAfterItems({
  projectName,
  projectRoot,
  action,
  onClose,
}: {
  projectName: string;
  projectRoot: string;
  action: ActionInfo;
  onClose: () => void;
}) {
  const wait = useRunAfterWait(projectName, action.name);
  const options = useRunAfterOptions(projectName, projectRoot, action.name);

  const pick = (option: RunAfterOption) => {
    onClose();
    startRunAfter(projectName, action, option, wait?.inputValues).catch((err: unknown) =>
      toast.error("Couldn't set it to wait", { description: String(err) }),
    );
  };
  const end = (run: boolean) => {
    onClose();
    void takeRunAfter(projectName, action.name).then((taken) => {
      if (taken && run) runWaited(taken);
    });
  };

  if (!wait) {
    return (
      <>
        <ActionRunAfterSubmenu label="Run after" options={options} onPick={pick} />
        <ContextMenuSeparator />
      </>
    );
  }
  const others = options.filter((o) => !(o.on === wait.on && o.target === wait.target));
  const detail = [wait.now, choicesText(action, wait.inputValues)].filter(Boolean).join(" · ");
  return (
    <>
      <div role="status" className="flex max-w-[300px] gap-2 px-3 pb-1.5 pt-1">
        <span className="flex shrink-0 items-center pt-0.5 text-[var(--accent-amber)]">
          <ClockIcon size={14} />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[11px] text-[var(--text-primary)]">Runs after {wait.label}</span>
          {detail && <span className="text-[10px] leading-snug text-[var(--text-muted)]">{detail}</span>}
        </span>
      </div>
      <ContextMenuItem
        label="Run now"
        icon={
          <span className="flex w-[14px] justify-center">
            <PlayIcon size={11} />
          </span>
        }
        onClick={() => end(true)}
      />
      <ActionRunAfterSubmenu label="Wait for something else" options={others} onPick={pick} />
      <ContextMenuItem label="Don't run" icon={<XIcon />} onClick={() => end(false)} />
      <ContextMenuSeparator />
    </>
  );
}
