import { ActionInputsModal } from "./ActionInputsModal";
import { ActionRunCard } from "./ActionRunCard";
import { ConfirmRunDialog } from "./ConfirmRunDialog";
import type { ProjectActionsModals } from "../../hooks/useProjectActions";
import { openTestFile } from "../../openTestFile";

interface ModalsProps {
  projectName: string;
  actionModals: ProjectActionsModals;
}

export function Modals({ projectName, actionModals }: ModalsProps) {
  const { confirm, inputs, running } = actionModals;
  return (
    <>
      <ConfirmRunDialog
        label={confirm.action?.label ?? null}
        command={confirm.command}
        onCancel={confirm.onCancel}
        onConfirm={confirm.onConfirm}
      />

      {inputs.action && (
        <ActionInputsModal
          projectName={projectName}
          action={inputs.action}
          initial={inputs.initial}
          onCancel={inputs.onCancel}
          onSubmit={inputs.onSubmit}
        />
      )}

      {running.shown && (
        <ActionRunCard
          key={running.shown.id}
          label={running.shown.action.label}
          runKey={running.shown.runKey}
          run={running.shown.run}
          startedAt={running.shown.startedAt}
          onClose={running.onClose}
          onRunAgain={running.onRunAgain}
          onStop={running.onStop}
          fix={{ projectName, cmd: running.shown.failedOnly ?? running.shown.action.cmd }}
          failedOnly={running.shown.failedOnly !== undefined}
          onRunFailed={running.onRunFailed}
          onOpenFailure={(failure) => void openTestFile(projectName, failure, running.shown?.action.cwd)}
        />
      )}
    </>
  );
}
