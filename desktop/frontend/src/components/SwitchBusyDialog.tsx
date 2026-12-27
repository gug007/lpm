import { agentsWorking } from "../busyAgents";
import type { AskedSwitch } from "../hooks/useSwitchGuard";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface SwitchBusyDialogProps {
  asked: AskedSwitch | null;
  onDismiss: () => void;
}

/** Asks before a branch switch changes the files an agent is working on. */
export function SwitchBusyDialog({ asked, onDismiss }: SwitchBusyDialogProps) {
  const one = asked?.agents.length === 1;
  return (
    <ConfirmDialog
      open={asked !== null}
      title={asked ? `Switch while ${agentsWorking(asked.agents)}?` : undefined}
      zIndexClassName="z-[70]"
      body={
        <>
          The files here become those of{" "}
          <span className="break-words font-medium text-[var(--text-primary)]">{asked?.branch}</span>, and{" "}
          {one ? "its" : "their"} next edits land there.
        </>
      }
      confirmLabel="Switch"
      onCancel={onDismiss}
      onConfirm={() => {
        onDismiss();
        asked?.run();
      }}
    />
  );
}
