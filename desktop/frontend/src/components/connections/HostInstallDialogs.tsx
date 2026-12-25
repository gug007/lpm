import { useState } from "react";
import { ConfirmDialog } from "../ui/ConfirmDialog";

export type HostInstallQuestion = "update" | "remove" | null;

// What replacing or removing lpm on a server we manage over SSH does there,
// before it's done.
export function HostInstallDialogs({
  question,
  name,
  behind,
  actionLabel,
  keepsTerminals,
  onClose,
  onUpdate,
  onRemove,
}: {
  question: HostInstallQuestion;
  name: string;
  behind: boolean;
  actionLabel: string;
  keepsTerminals: boolean;
  onClose: () => void;
  onUpdate: () => void;
  onRemove: (purge: boolean) => void;
}) {
  // Deleting the host's ~/.lpm is a separate decision from removing the install,
  // and it is not one to carry over from a dialog someone already cancelled.
  const [purgeData, setPurgeData] = useState(false);
  const close = () => {
    setPurgeData(false);
    onClose();
  };

  return (
    <>
      <ConfirmDialog
        open={question === "update"}
        title={behind ? `Update ${name}` : `Reinstall lpm on ${name}`}
        variant="destructive"
        confirmLabel={actionLabel}
        body={
          <>
            This installs the current release on{" "}
            <span className="font-medium text-[var(--text-primary)]">{name}</span> and restarts lpm
            there.{" "}
            {keepsTerminals
              ? "Its terminals, agents and services keep running through the restart."
              : "Its terminals close and agents stop mid-task; Claude Code and Codex tabs can resume their conversations when you reopen the project. Services keep running."}
          </>
        }
        onCancel={close}
        onConfirm={() => {
          close();
          onUpdate();
        }}
      />
      <ConfirmDialog
        open={question === "remove"}
        title={`Remove lpm from ${name}`}
        variant="destructive"
        confirmLabel="Remove lpm"
        // Deleting the machine's data is the one step nothing can undo, so it is
        // the one that asks for the name to be typed. Removing the install alone
        // is as reversible as reinstalling it.
        confirmText={purgeData ? name : undefined}
        body={
          <div className="space-y-3">
            <p>
              This uninstalls lpm from{" "}
              <span className="font-medium text-[var(--text-primary)]">{name}</span> and disconnects
              it. Services and agents running there stop. Your projects and files on that machine
              are left alone.
            </p>
            <label className="flex items-start gap-2 text-[12px] text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={purgeData}
                onChange={(e) => setPurgeData(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-cyan)]"
              />
              <span>
                Also delete all its lpm data — notes and their key, to-dos, agent memory, settings,
                project configuration, and the identity it pairs with. Can&rsquo;t be undone.
              </span>
            </label>
          </div>
        }
        onCancel={close}
        onConfirm={() => {
          close();
          onRemove(purgeData);
        }}
      />
    </>
  );
}
