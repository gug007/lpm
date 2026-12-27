import { useState } from "react";
import { HideQuickTerminal } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { defaultQuickTerminalKey, globalKeyLabel } from "../../quickTerminalKeys";
import { useSettingsStore } from "../../store/settings";
import { shortPath } from "../../toolkit";
import { XIcon } from "../icons";
import { GoToProjectButton } from "./GoToProjectButton";
import { asShellSees, goToFolder, isIn } from "./goToFolder";
import { keepAsTab } from "./keepAsTab";
import { KeepAsTabButton } from "./KeepAsTabButton";
import { useOpenProject } from "./useOpenProject";
import { shellIsAtPrompt, useShellAtPrompt } from "./useShellAtPrompt";
import { useShellFolder } from "./useShellFolder";

interface QuickTerminalHeaderProps {
  label: string;
  terminalId: string | null;
  /** The folder the shell started in. */
  cwd: string;
  shown: boolean;
  /** The shell isn't this window's any more. */
  onGone: () => void;
}

export function QuickTerminalHeader({ label, terminalId, cwd, shown, onGone }: QuickTerminalHeaderProps) {
  const key = useSettingsStore((s) => s.quickTerminal?.key ?? defaultQuickTerminalKey());
  const { folder, wentTo } = useShellFolder(terminalId, cwd, shown);
  const atPrompt = useShellAtPrompt(terminalId, shown);
  const project = useOpenProject(shown);
  const [keeping, setKeeping] = useState(false);
  const there = project && asShellSees(project.root, cwd);
  const elsewhere = project !== null && there !== null && folder !== "" && !isIn(folder, project.root);

  const go = async () => {
    if (!terminalId || !project || !there || !(await shellIsAtPrompt(terminalId))) return;
    await goToFolder(terminalId, there);
    wentTo(project.root);
  };

  const keep = async () => {
    if (!terminalId) return;
    setKeeping(true);
    try {
      await keepAsTab(terminalId, onGone);
    } catch (err) {
      toast.error(`Couldn't keep it as a tab: ${String(err)}`);
    } finally {
      setKeeping(false);
    }
  };

  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[var(--border)] px-3 text-xs">
      <span className="shrink-0 font-medium">{label}</span>
      <span className="min-w-0 truncate font-mono text-[var(--text-muted)]">{shortPath(folder)}</span>
      {terminalId && atPrompt && elsewhere && <GoToProjectButton label={project.label} onClick={() => void go()} />}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {terminalId && <KeepAsTabButton disabled={keeping} onClick={() => void keep()} />}
        <span className="text-[var(--text-muted)]">{globalKeyLabel(key)} or Esc to hide</span>
        <button
          type="button"
          onClick={() => void HideQuickTerminal()}
          aria-label="Hide"
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      </div>
    </div>
  );
}
