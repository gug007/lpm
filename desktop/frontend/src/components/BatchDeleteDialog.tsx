import { useEffect, useRef, useState } from "react";
import { Modal } from "./ui/Modal";
import { DeletedCopiesList } from "./DeletedCopiesList";
import { KeptOriginalsList } from "./KeptOriginalsList";
import { useSafeRemoval } from "../hooks/useSafeRemoval";
import { useSpared } from "../hooks/useSpared";
import { projectDisplayName } from "./ProjectNameDisplay";
import {
  partitionRemoval,
  removalConfirmPhrase,
  removalSummary,
  removalTitle,
  removalVerb,
} from "../removalGroups";
import type { ProjectInfo } from "../types";

interface BatchDeleteDialogProps {
  open: boolean;
  // The whole removal set, copies of a removed original included.
  projects: ProjectInfo[];
  projectByName: Map<string, ProjectInfo>;
  // Every project here is a copy offered for removal because its pull request has
  // merged.
  merged?: boolean;
  onCancel: () => void;
  // The ones left ticked.
  onConfirm: (names: string[]) => void;
}

// Asks before several projects go. Each can be left out here, and a phrase has to
// be typed unless a look at the copies finds that nothing is lost with them.
export function BatchDeleteDialog({
  open,
  projects,
  projectByName,
  merged = false,
  onCancel,
  onConfirm,
}: BatchDeleteDialogProps) {
  const [typed, setTyped] = useState("");
  useEffect(() => setTyped(""), [open]);

  const all = partitionRemoval(projects);
  const choice = useSpared(projects, open);
  const going = projects.filter((p) => !choice.spared.has(p.name));
  const groups = partitionRemoval(going);
  const total = going.length;
  const phrase = removalConfirmPhrase(groups);
  const confirmNow = () => onConfirm(going.map((p) => p.name));
  const { checks, safe, confirming, confirmSafe } = useSafeRemoval(all.deleted, {
    open,
    merged,
    going,
    onConfirm: confirmNow,
  });
  // Not taken away from someone already typing in it.
  const asks = total > 0 && (!safe || typed !== "");
  const canConfirm = total > 0 && (asks ? typed.trim() === phrase : !confirming);
  const confirm = asks ? confirmNow : confirmSafe;
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open && !asks) cancelRef.current?.focus();
  }, [open, asks]);
  // One on its own is left out by cancelling.
  const ticks = projects.length > 1 ? choice : undefined;
  const label = (p: ProjectInfo) => projectDisplayName(p, projectByName.get(p.parentName ?? ""));

  return (
    <Modal
      open={open}
      onClose={onCancel}
      zIndexClassName="z-[60]"
      contentClassName="w-[460px] max-w-[calc(100vw-32px)] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-6 shadow-xl"
    >
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{removalTitle(groups)}</h3>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{removalSummary(groups)}</p>

      {all.deleted.length > 0 && (
        <DeletedCopiesList
          copies={all.deleted}
          checks={checks}
          labelOf={label}
          choice={ticks}
          safe={safe}
          className="mt-4"
        />
      )}
      {all.kept.length > 0 && <KeptOriginalsList originals={all.kept} labelOf={label} choice={ticks} />}

      {asks && (
        <>
          <label className="mt-4 block text-[11px] text-[var(--text-muted)]">
            Type{" "}
            <span className="select-all rounded bg-[var(--bg-hover)] px-1 font-mono text-[var(--text-secondary)]">
              {phrase}
            </span>{" "}
            to confirm
          </label>
          <input
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canConfirm) {
                e.preventDefault();
                confirmNow();
              }
            }}
            placeholder={phrase}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-cyan)]"
          />
        </>
      )}

      <div className="mt-5 flex justify-end gap-2">
        <button
          ref={cancelRef}
          onClick={onCancel}
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          Cancel
        </button>
        <button
          onClick={confirm}
          disabled={!canConfirm}
          className="rounded-lg bg-[var(--accent-red)] px-4 py-2 text-sm font-medium text-white transition-all hover:opacity-85 disabled:opacity-40"
        >
          {total > 0 ? `${removalVerb(groups)} ${total}` : removalVerb(all)}
        </button>
      </div>
    </Modal>
  );
}
