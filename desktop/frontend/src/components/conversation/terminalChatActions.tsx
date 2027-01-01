import { fileMention } from "../../mentionPath";
import { toast } from "../../notifications/toast";
import { joinAbs, relTo } from "../../path";
import { stripMarker } from "../../peer/markers";
import { useComposerStore } from "../../store/composer";
import { rememberChip } from "../../store/composerChipMemory";
import { insertComposerText } from "../../store/composerDrafts";
import { openFileViewer } from "../../store/fileViewer";
import { sendToTerminal } from "../../store/terminalTargets";
import { formatQuote } from "../composerQuote";
import { loadFileIndex } from "../terminal/fileIndex";
import { filesExist, openPrinted } from "../terminal/pathLinkProvider";
import type { ConversationActions } from "./conversationScope";
import { TabPromptComposer, type PromptComposerTab } from "./TabPromptComposer";

export interface TerminalChat extends PromptComposerTab {
  sshRoot: string;
  /** The chat sits in a dialog, which the files it opens go over. */
  overDialog?: boolean;
}

type TerminalChatActions = Pick<
  ConversationActions,
  "openFile" | "openDiff" | "relative" | "resolve" | "openPath" | "isFile" | "send" | "quote" | "mention" | "edit" | "composer" | "origin"
>;

// What every chat over a terminal's agent does with its folder, its composer
// and its agent, wherever the chat is drawn.
export function terminalChatActions(chat: TerminalChat): TerminalChatActions {
  const { terminalId, historyKey, projectName, cwd, sshRoot, overDialog } = chat;
  const toComposer = (text: string, images?: Record<string, string>) => {
    if (!insertComposerText(terminalId, historyKey, text, true, images)) useComposerStore.getState().setOpen(true);
  };
  // An agent on a connected computer names its files without that computer's marker.
  const relative = (path: string) => stripMarker(relTo(joinAbs(cwd, path), cwd));
  const open = (path: string, diff: boolean, line = 0) =>
    openFileViewer({ absPath: joinAbs(cwd, path), line, col: 0, projectRoot: cwd, overDialog, diff });
  return {
    openFile: (path, line) => open(path, false, line),
    openDiff: (path) => open(path, true),
    relative,
    resolve: (path) => joinAbs(cwd, path),
    openPath: (path) => void openPrinted(path, cwd, sshRoot),
    isFile: async ({ raw, bare }) =>
      bare ? ((await loadFileIndex(cwd))?.byName.has(raw) ?? false) : (await filesExist([raw], cwd, sshRoot))[0],
    send: (input) => {
      if (chat.agentAway()) return false;
      if (sendToTerminal(projectName, terminalId, input)) return true;
      toast.error("Couldn't send it. Try from the terminal.");
      return false;
    },
    quote: (text) => toComposer(formatQuote(text)),
    mention: (path) => {
      const { text, spec } = fileMention(relative(path), chat.session().provider);
      rememberChip(terminalId, text, spec);
      if (!insertComposerText(terminalId, historyKey, `${text} `)) useComposerStore.getState().setOpen(true);
    },
    edit: toComposer,
    composer: (edit) => <TabPromptComposer edit={edit} tab={chat} />,
    origin: () => ({ projectName, terminalId, label: chat.label() }),
  };
}
