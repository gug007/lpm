import { useState } from "react";
import { CircleCheck, ListChecks, X } from "lucide-react";
import { FixStartItem } from "../../../bridge/commands";
import { useHeldStart } from "../../hooks/useHeldStart";
import { toast } from "../../notifications/toast";
import { joinPath } from "../../path";
import { rememberStartAnyway } from "../../startAnyway";
import { startCheckTitle } from "../../startCheck";
import { useAppStore } from "../../store/app";
import { openFileViewer } from "../../store/fileViewer";
import { useStartCheck } from "../../store/startCheck";
import type { StartItem } from "../../types";
import { BarButton } from "../BarButton";
import { StartCheckRow } from "./StartCheckRow";

interface StartCheckBarProps {
  projectName: string;
  projectLabel: string;
  projectRoot: string;
  running: boolean;
  visible: boolean;
  onStart: (profile: string) => void;
}

// Above a project whose start waits on things missing: packages nobody
// installed, an env file nobody copied. Each has what was found and, where lpm
// can, a button that sorts it out; the project starts once the user says so.
export function StartCheckBar({ projectName, projectLabel, projectRoot, running, visible, onStart }: StartCheckBarProps) {
  const { held, recheck } = useHeldStart(projectName, visible && !running);
  const [busy, setBusy] = useState<string | null>(null);
  if (!held || running) return null;
  const { items, profile } = held;
  const ready = items.length === 0;

  const fix = async (item: StartItem) => {
    setBusy(item.id);
    try {
      const { command, cwd, open } = await FixStartItem(projectName, profile, item.id);
      if (command) {
        useAppStore.getState().queueSpawnTask(projectName, { kind: "command", command, cwd: cwd ?? undefined });
      }
      if (open) openFileViewer({ absPath: joinPath(projectRoot, open), line: 0, col: 0, projectRoot });
    } catch (err) {
      toast.error(`Couldn't sort that out: ${err}`);
    } finally {
      setBusy(null);
      void recheck();
    }
  };

  const checkAgain = async () => {
    setBusy("check");
    await recheck();
    setBusy(null);
  };

  const start = () => {
    if (!ready) rememberStartAnyway(projectName, items.map((item) => item.id));
    onStart(profile);
  };

  return (
    <div
      role="status"
      className="mt-1 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px]"
    >
      <div className="flex items-center gap-2.5">
        {ready ? (
          <CircleCheck size={13} className="shrink-0 text-[var(--accent-green)]" />
        ) : (
          <ListChecks size={13} className="shrink-0 text-[var(--accent-amber)]" />
        )}
        <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
          {startCheckTitle(items.length, projectLabel)}
        </span>
        {!ready && (
          <BarButton disabled={busy === "check"} onClick={() => void checkAgain()}>
            Check again
          </BarButton>
        )}
        <BarButton strong={ready} onClick={start}>
          {ready ? "Start" : "Start anyway"}
        </BarButton>
        <BarButton
          aria-label="Dismiss"
          icon={<X size={13} />}
          onClick={() => useStartCheck.getState().drop(projectName)}
        />
      </div>
      {!ready && (
        <ul className="mt-1 flex flex-col gap-1 pb-0.5 pl-[23px]">
          {items.map((item) => (
            <StartCheckRow key={item.id} item={item} busy={busy === item.id} onFix={() => void fix(item)} />
          ))}
        </ul>
      )}
    </div>
  );
}
