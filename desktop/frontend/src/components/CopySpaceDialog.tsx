import { useEffect, useMemo, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { FreeCopySpace } from "../../bridge/commands";
import { copyInUse, copySpaceChoice } from "../copySpaceChoice";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { useCopySpaceStore } from "../store/copySpace";
import { formatDisk } from "../formatDisk";
import type { ProjectInfo } from "../types";
import { CopySpaceRow } from "./CopySpaceRow";
import { HardDriveIcon } from "./icons";
import { projectDisplayName } from "./ProjectNameDisplay";
import { Modal } from "./ui/Modal";
import { useCopySpaces } from "./useCopySpaces";

/** A project's copies with what each takes of its own, and a way to free the
 *  dependencies and build caches of the ticked ones. One in use can't be ticked. */
export function CopySpaceDialog() {
  const { original, from, ticked, tick, close } = useCopySpaceStore();
  const projects = useAppStore((s) => s.projects);
  const copies = useMemo(
    () => (original ? projects.filter((p) => p.parentName === original) : []),
    [projects, original],
  );
  // The copy it was opened from is measured first.
  const names = copies.map((p) => p.name).sort((a, b) => Number(b === from) - Number(a === from));
  const { spaces, remeasure } = useCopySpaces(names);
  const [freeing, setFreeing] = useState(false);

  const stateOf = (p: ProjectInfo) => copyInUse(p, spaces.get(p.name));
  const gotBusy = copies.filter((p) => ticked.has(p.name) && stateOf(p) !== null).map((p) => p.name).join("\n");
  useEffect(() => {
    if (gotBusy) tick(gotBusy.split("\n"), false);
  }, [gotBusy, tick]);

  if (!original) return null;
  const parent = projects.find((p) => p.name === original);
  const title = parent ? projectDisplayName(parent) : original;
  const { chosen, measuring, label } = copySpaceChoice(copies, spaces, ticked);
  const measured = copies.every((p) => spaces.has(p.name));
  const total = copies.reduce((n, p) => n + (spaces.get(p.name)?.bytes ?? 0), 0);
  const scale = Math.max(0, ...copies.map((p) => spaces.get(p.name)?.bytes ?? 0));
  const states = copies.map(stateOf).filter((state) => state !== null);
  const isAnyUsed = states.some((state) => state !== "kept");

  const free = async () => {
    setFreeing(true);
    let freed = 0;
    const done: string[] = [];
    const failed: string[] = [];
    for (const { name } of chosen) {
      // Freeing the ones before it takes a while, and this one may be in use by now.
      const p = useAppStore.getState().projects.find((now) => now.name === name);
      if (!p) continue;
      const shown = projectDisplayName(p, parent);
      if (copyInUse(p)) {
        failed.push(`${shown} is in use now, so it was left alone.`);
        continue;
      }
      try {
        freed += Number(await FreeCopySpace(name)) || 0;
        done.push(name);
      } catch (err) {
        failed.push(`${shown}: ${err}`);
      }
    }
    setFreeing(false);
    tick(done, false);
    remeasure();
    if (freed > 0) {
      toast.success(`Freed ${formatDisk(freed)}`, {
        description: "Each copy installs its dependencies again on its next Start.",
      });
    }
    if (failed.length > 0) {
      toast.error("Couldn't free some space", { description: failed.join("\n") });
    }
  };

  return (
    <Modal
      open
      onClose={close}
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[80vh] w-[min(520px,92vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="flex shrink-0 items-start gap-3 px-6 pb-3 pt-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] ring-1 ring-inset ring-[var(--accent-cyan)]/20">
          <HardDriveIcon size={18} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
            Free space in {title} copies
            {measured && total > 0 && (
              <span className="font-normal text-[var(--text-muted)]"> · {formatDisk(total)}</span>
            )}
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
            What each copy takes of its own. Dependencies and build files come back by themselves: a
            copy installs its dependencies again on its next Start. Code, changes and .env files stay.
          </p>
        </div>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-[var(--border)] overflow-y-auto border-y border-[var(--border)]">
        {copies.map((p) => (
          <CopySpaceRow
            key={p.name}
            label={projectDisplayName(p, parent)}
            worktree={Boolean(p.worktree)}
            space={spaces.get(p.name)}
            state={stateOf(p)}
            scale={scale}
            ticked={ticked.has(p.name)}
            disabled={freeing}
            onTick={(on) => tick([p.name], on)}
          />
        ))}
      </ul>
      <div className="flex shrink-0 items-center justify-end gap-2 px-6 pb-6 pt-4">
        {states.length > 0 && (
          <p className="mr-auto text-[11.5px] leading-snug text-[var(--text-muted)]">
            {isAnyUsed ? "Copies in use are left alone." : "You asked lpm never to clean some of these."}
          </p>
        )}
        <button
          type="button"
          onClick={close}
          className="rounded-lg px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => void free()}
          disabled={freeing || measuring > 0 || chosen.length === 0}
          className="flex shrink-0 items-center gap-2 rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {!freeing && measuring > 0 && (
            <LoaderCircle size={12} strokeWidth={2.5} aria-hidden="true" className="animate-spin" />
          )}
          {freeing ? "Freeing…" : label}
        </button>
      </div>
    </Modal>
  );
}
