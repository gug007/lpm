import { fileMention } from "../../mentionPath";
import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import { rememberChip } from "../../store/composerChipMemory";
import { insertComposerText } from "../../store/composerDrafts";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";

// The terminal a mention goes to: the one whose input the project showed
// last, else its first tab.
export function mentionTargetOf(
  targets: readonly TerminalTargetInfo[],
  recent: string | undefined,
): TerminalTargetInfo | null {
  return targets.find((t) => t.id === recent) ?? targets[0] ?? null;
}

export function mentionTarget(projectName: string): TerminalTargetInfo | null {
  return mentionTargetOf(
    useTerminalTargets.getState().byProject[projectName] ?? [],
    useComposerStore.getState().recent[projectName],
  );
}

// "@path" into that terminal's input. An input that isn't on screen gets it in
// its parked prompt and is brought into view, open; `reveal` brings it into
// view even when it took the text live, for a caller that covers it.
export function mentionInAgent(projectName: string, target: TerminalTargetInfo, path: string, reveal = false): void {
  mentionAllInAgent(projectName, target, [path], reveal);
}

/** Several files into one message, in order. */
export function mentionAllInAgent(
  projectName: string,
  target: TerminalTargetInfo,
  paths: readonly string[],
  reveal = false,
): void {
  const words = paths.map((path) => {
    const { text, spec } = fileMention(path, target.agent);
    rememberChip(target.id, text, spec);
    return `${text} `;
  });
  if (insertComposerText(target.id, target.historyKey, words.join("")) && !reveal) return;
  useComposerStore.getState().setOpen(true);
  useAppStore.getState().focusProjectTerminal(projectName, target.id);
}
