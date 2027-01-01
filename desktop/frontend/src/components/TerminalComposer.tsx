import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { announceClosedPrompt } from "../closedPrompt";
import { useComposerExpand } from "../hooks/useComposerExpand";
import { beginSaving, endSaving, holdForSaving, landedPath, noteSavingChips, savingKind, useSavingImages, type SavingKind } from "../store/composerSavingImages";
import { deliverSavedImage, settleTabImage, subscribeTabEvents, withTabBack } from "../store/composerTabEvents";
import { ComposerExpandButton } from "./ComposerExpandButton";
import { clearSavingChip, createSavingChip, markSavingChip } from "./composerSavingChip";
import { previewLabel } from "./composerTabLabel";
import { showImageSaveError } from "./terminal/imageSaveError";
import { toast } from "../notifications/toast";
import {
  DeleteMemorySession,
  FileExists,
  ListDirs,
  NotesReadFileAsInput,
  ReadClipboardFiles,
  ReadClipboardImage,
  ReadClipboardText,
  RemoteSetComposerDraft,
  RenameMemorySession,
  SaveClipboardImage,
  UploadClipboardImageForTerminal,
} from "../../bridge/commands";
import { pointInBox, registerFileDropHandler } from "../fileDrop";
import { watchFileDrag } from "../fileDragWatch";
import { peerSlugOf, prefixRoot, PEER_UPLOAD_MAX_BYTES } from "../peer/markers";
import { uploadPeerFile } from "../peer/uploadFiles";
import { useAIPicker } from "../hooks/useAIPicker";
import { getSettings } from "../store/settings";
import { RemoteDraftEcho } from "../store/remoteDraftEcho";
import { useTerminalCommands } from "../store/terminalCommands";
import { runsAsShell } from "../composerShell";
import { ComposerShellSign } from "./ComposerShellSign";
import {
  useEnabledComposerActions,
  type ComposerAction,
} from "../store/composerActions";
import {
  composerRewriteOf,
  endComposerRewrite,
  startComposerRewrite,
  useComposerRewrite,
} from "../store/composerRewrites";
import { ComposerActionsModal } from "./ComposerActionsModal";
import { ComposerVariantsModal } from "./ComposerVariantsModal";
import { ComposerAgentBanner } from "./ComposerAgentBanner";
import { ComposerToolbar } from "./ComposerToolbar";
import type { AgentDialogOption } from "../agentDialog";
import { readAgentDialog } from "../agentDialogScreen";
import { takeAgentModeKey } from "../agentModeKey";
import { useAgentAskFocus } from "../hooks/useAgentAskFocus";
import { providerMeta } from "../agentStatus";
import { stopKeys } from "../agentStop";
import { forwardedTo, typedMessage } from "../conversation/agentsTray";
import { setOpenAgent, useOpenAgent } from "../store/agentTray";
import { useAgentStop } from "../hooks/useAgentStop";
import { EMPTY_PICK, switchableCLI } from "../agentModelSwitch";
import { isAgentSessionProvider, type AgentSessionRef } from "../agentSession";
import { heldBySwitch, useAgentModelSwitch } from "../hooks/useAgentModelSwitch";
import { useAgentModelName, useAgentModelPicks } from "../store/agentModelPicks";
import {
  createInputTab,
  deliverPromptDraft,
  isLoneBlank,
  loadComposerDraft,
  saveComposerDraft,
  subscribeComposerInsert,
  subscribeComposerFocus,
  subscribeInboundPrompt,
  subscribeRemoteDraft,
  tabFromPrompt,
  tiesOf,
  type ComposerHistoryEntry,
  type ComposerInputTab,
  type ComposerStash,
  type PromptTies,
} from "../store/composerDrafts";
import { holdForEdit, type EditedTiming } from "../store/sendLater";
import { setComposerWriting } from "../store/composerWriting";
import { recallRing, stepRecall } from "./composerRecall";
import { createPickLoads } from "./composerPickLoads";
import { fillPickedSpot, hasPickedSpot, markPickedSpot } from "./composerPickedSpot";
import { unsentRemainder } from "./composerRemainder";
import { recordMessage } from "../store/messageHistory";
import { runChatCommand } from "../conversation/chatCommands";
import { buildTerminalPayload, toastUploadFailed } from "../composerPayload";
import { blockBreak, insertBlockAtCaret } from "./composerQuote";
import { openFileViewer } from "../store/fileViewer";
import { useAppStore } from "../store/app";
import { ComposerTabStrip, type ComposerTabView } from "./ComposerTabStrip";
import { ComposerReadAloudBar } from "./ComposerReadAloudBar";
import { SendToTerminalModal } from "./SendToTerminalModal";
import type { SendPrompt } from "./SendPromptPreview";
import { promptWithImagePaths } from "../sendToNewTab";
import type { DuplicatePromptSeed, RunPromptHere } from "./BulkDuplicateDialog";
import { ImagePreviewPopover } from "./ImagePreviewPopover";
import { MemoryPreviewPopover } from "./MemoryPreviewPopover";
import { ImageLightbox } from "./ImageLightbox";
import { loadImageDataUrl, seedImageDataUrl } from "./imageDataUrl";
import { goneChips, markGoneChip, pictureGone } from "./composerGonePictures";
import { TerminalDropOverlay } from "./terminal/TerminalDropOverlay";
import { readBackendImage, readPasteContent, unlessNativePaste } from "./terminal/clipboardRead";
import { TERMINAL_FONT_FAMILY, composerFontSize } from "./terminal-utils";
import { basename, joinAbs } from "../path";
import { composerPlaceholder } from "../composerText";
import { useConversationAsked } from "../store/conversationAsked";
import {
  caretEdges,
  caretOffsetInSerialized,
  chipAfterCaret,
  chipBeforeCaret,
  createImageChip,
  fragmentClipboardPayload,
  highlightCommand,
  insertItemsAtCaret,
  insertSpacedAtCaret,
  isEditorEmpty,
  isImagePath,
  lineBeforeCaret,
  normalizeComposer,
  payloadToItems,
  placeCaretAtEnd,
  placeCaretAtSerializedOffset,
  placeCaretFromPoint,
  presentImageTokens,
  relabelImageChips,
  removeChip,
  renderFileChip,
  renderFolderChip,
  replaceArgFragment,
  replaceMentionFragment,
  replaceMentionFragmentWith,
  replaceSlashFragment,
  replaceSlashFragmentWith,
  selectChip,
  selectedChip,
  selectionClipboardPayload,
  serializeEditor,
  setChipThumbnail,
  setEditorContent,
  settleSelection,
  splitByImageTokens,
  textBeforeCaret,
  type ComposerImage,
} from "./composerEditor";
import { memoryPillAt, memoryPillRect } from "./composerMemoryPill";
import { chipMentions, createMentionChip, mentionOf, projectMentionChipsFor } from "./composerMentionChips";
import type { AgentTab } from "../agentMentions";
import { type Captured, type ChipSpec } from "./composerChips";
import {
  captureGit,
  noteBlock,
  pasteChip,
  quoteChip,
  referenceChip,
  serviceChip,
  serviceLogBody,
  terminalPick,
} from "./composerChipCapture";
import { ComposerChipCard } from "./ComposerChipCard";
import { ComposerChipPreview } from "./ComposerChipPreview";
import { rememberChip, rememberedChips } from "../store/composerChipMemory";
import { anchorEditor } from "./composerCanon";
import {
  deleteBeside,
  deleteSelection,
  extendSelection,
  insertLineBreak,
  insertPlainText,
  killToLineBoundary,
  killToLineEnd,
  lastKill,
  moveToLineEdge,
  stepCaret,
} from "./composerEditKeys";
import { useComposerAttach } from "../hooks/useComposerAttach";
import { useComposerDragMove } from "../hooks/useComposerDragMove";
import { useGonePictures } from "../hooks/useGonePictures";
import { useComposerUndo, type UndoSnapshot } from "../hooks/useComposerUndo";
import { useDraftReplaced } from "../hooks/useDraftReplaced";
import { useProjectRecall } from "../hooks/useProjectRecall";
import { useReportUnsentText } from "../hooks/useReportUnsentText";
import {
  readClipboardPayload,
  writeClipboardPayload,
} from "./composerClipboard";
import { composerChord, composerKeepsCtrlChord, isFormatInput, runComposerEdit } from "./composerKeys";
import { isLinux, isMac } from "../platform";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { useSlashCommands } from "../hooks/useSlashCommands";
import { useComposerAnswer } from "../hooks/useComposerAnswer";
import { useComposerAskAnswer } from "../hooks/useComposerAskAnswer";
import { useComposerAskChoice } from "../hooks/useComposerAskChoice";
import { answerInComposer, askAnswerPlaceholder } from "../store/askAnswer";
import { useBoxedAnswer } from "../store/boxedAnswer";
import { answerBox } from "../agentDialogInput";
import { useVideoSubjects } from "../hooks/useVideoSubjects";
import { DEFAULT_VIDEO_SUBJECT, type VideoSubject } from "../videoSubjects";
import { VIDEO_SKILL } from "../videoRequest";
import { useLpmCommandRun } from "../hooks/useLpmCommandRun";
import { useCommandsOpen } from "../store/commandsOpen";
import {
  detectAICLI,
  hintCommandAt,
  refreshedCommands,
  SLASH_TRIGGER,
  slashFragmentAt,
  type SlashCommand,
} from "../slashCommands";
import { MentionMenu } from "./MentionMenu";
import { findPart, withPart, type PromptPart } from "../composerPart";
import { useMentions } from "../hooks/useMentions";
import { useRefineSelection } from "../hooks/useRefineSelection";
import type { ForkedTab } from "../hooks/terminals/types";
import type { AICLI } from "../types";
import { useSendElsewhere } from "../hooks/useSendElsewhere";
import { useScheduledEdit } from "../hooks/useScheduledEdit";
import { useMemorySessions } from "../hooks/useMemorySessions";
import { MENTION_TRIGGER, rankMentions, refreshedMentions, type MentionItem } from "../mentions";
import { folderStep } from "../mentionSearch";
import { mentionPath } from "../mentionPath";
import { enterHint, tabHint } from "../shortcutHints";
import { memoryInvocation, type TerminalMemoryRef } from "../terminalMemory";
import { useComposerSendLater, type ComposerPrompt, type SendLaterPicker } from "../hooks/useComposerSendLater";
import { limitAgentFor, type LimitAgent } from "../sendLater/limitReset";
import { DRAFT_FAILED, fileDraft } from "../sendLater/actions";
import { readFreshChanges } from "../sendLater/freshChanges";
import { hasFreshChanges } from "./freshChanges";
import { errorText } from "../errorText";
import { updateTodo } from "../store/todos";
import { keepAsTodo, TODO_NOT_SAVED, todoKeptToast, todoListName } from "../todoKeep";
import { SendLaterPopover } from "./SendLaterPopover";
import { SendLaterStrip } from "./SendLaterStrip";
import { ScheduledEditBar } from "./ScheduledEditBar";
import { ComposerTodoStrip } from "./ComposerTodoStrip";
import { todoFreeFor, todoLeftTab, todoSentIn, todoStillWaits, todoWentTo } from "../todoTab";
import { ComposerAskBanner } from "./ComposerAskBanner";
import { ComposerAskChoice } from "./ComposerAskChoice";
import { ComposerQueue } from "./ComposerQueue";
import { isImeComposing } from "../imeComposing";
import { MACHINE } from "../machineWords";
import { sendWithoutScrolling } from "../conversation/pending";
import { notePromptOrigin } from "../conversation/promptOrigin";
import { useDictatedDrafts } from "./useDictatedDrafts";
import { useDictatedSend } from "../hooks/useDictatedSend";
import { useLiveWords } from "../hooks/useLiveWords";
import { DictationLiveWords } from "./dictation/DictationLiveWords";
import type { ComposerLaunch } from "../composerLaunch";
import { wslDistroOf } from "../wslPath";
import { FIELD_SIZE_CLASS, PLACEHOLDER_SPOT_CLASS } from "./InputComposer";

interface TerminalComposerProps {
  // Terminal whose draft this composer owns; its draft is persisted per id.
  terminalId: string;
  // Stable per-terminal id used to scope message history. The live terminalId
  // changes across restarts, so history is keyed by this instead — otherwise it
  // would fall back to matching by label and bleed across terminals.
  historyKey: string;
  // Project the target terminal belongs to; tags each sent message in history.
  projectName: string;
  // Whether the composer is actually on screen (false while glancing at a
  // service/browser tab, or while another project is selected). A hidden→shown
  // transition refocuses the input.
  shown: boolean;
  // Whether this composer's pane is the focused one. Only the focused pane's
  // input grabs keyboard focus — otherwise every pane's composer would fight
  // over focus on mount / project switch-back.
  focused: boolean;
  // Label of the terminal that will receive the input.
  targetLabel: string;
  // The agent the input goes to, and whether it has taken a prompt yet; they
  // word the placeholder (see composerPlaceholder).
  agent?: string | null;
  agentStarted?: boolean;
  // Every terminal tab in the project, so the "@" menu can offer any one's
  // logs — not just this composer's own terminal — and the other agents.
  terminals: AgentTab[];
  // The agent conversation running in the target terminal, when its transcript
  // is readable on this Mac. Lets the model button read the level the session
  // stands at from the transcript, which outlives what the pane shows.
  session?: AgentSessionRef | null;
  // Working directory the AI CLI runs in when applying a composer action.
  cwd: string;
  // The target terminal's launch command, if any. Its leading binary tells us
  // which AI CLI is running there (e.g. "claude …" / "codex …"), which scopes the
  // "/" slash-command autocomplete. Absent / unrecognized keeps the menu off.
  launchCmd?: string;
  // Name of the project action this terminal was launched from, if any. Lets
  // "run in duplicates" run that same action on each copy instead of replaying
  // the resolved launch command (which may carry a one-off session id).
  actionName?: string;
  // Terminal font size; the composer text scales to match it. A launchpad's
  // input (launch) takes it as the text size itself.
  fontSize: number;
  // Whether the terminal's agent session can be forked, and how: into a new
  // tab here, or into a fresh copy of the project. Both live in the button
  // row's More menu unless the user gives them a button.
  canFork: boolean;
  // With a prompt, the fork starts on it. Null when it couldn't open.
  onFork: (prompt?: string | string[]) => Promise<ForkedTab | null | void> | void;
  canForkCopy: boolean;
  onForkCopy: () => void;
  // Returns false when the input could not be delivered (e.g. a dead session),
  // so the draft is kept rather than cleared. An array carries ordered segments
  // (text runs and image paths) to be delivered as separate pastes.
  onSubmit: (input: string | string[], now?: boolean) => boolean;
  onFocusTerminal: () => void;
  // The terminal is hidden under its chat, so Esc can't move to it.
  inChat?: boolean;
  // Files dropped anywhere on lpm's window but another composer come here: the
  // composer of a window over lpm, such as support's chat.
  takesAnyDrop?: boolean;
  // Whether the agent waits on a choice, where its terminal isn't one of this
  // window's panes (a shared tab).
  agentAsks?: () => boolean;
  // The agent's reported status says it waits on a choice in the terminal.
  agentWaiting?: boolean;
  // The agent is at work: with nothing typed, Stop takes Send's place.
  agentWorking?: boolean;
  // Hand the current prompt off to the "run in duplicates" flow. The host opens
  // the seeded Duplicate dialog for the seed's copies and, on confirm, calls
  // `runHere` with the prompt as edited there, for this terminal as copy #1 — so the
  // current project and every copy run it in parallel. Left out, the send menu
  // doesn't offer it.
  onRunInDuplicates?: (seed: DuplicatePromptSeed, runHere: RunPromptHere) => void;
  // Show a saved session in the Memory tab instead of inserting its invocation.
  onOpenMemorySession?: (sessionId: string) => void;
  // The memory session this terminal was last handed, if any — what lights the
  // memory button up. Absent `session` means the agent hasn't named it yet.
  memory?: TerminalMemoryRef;
  // Stop marking this terminal as working under a memory session. Only clears
  // lpm's own indicator; the agent keeps whatever it was told.
  onDetachMemory: () => void;
  // A tab someone else shared with this machine (SharedTabView). Only text
  // reaches it, so attachments, "@" mentions and the tools that act on a
  // project here (memory, composer actions, send later, another tab,
  // duplicates) are off.
  guest?: boolean;
  // No terminal yet: the input of an agent Send starts (composerLaunch.ts).
  // What needs the running agent (switching its model, stopping it, sending
  // when it's done or later) is off.
  launch?: ComposerLaunch;
}

// A message that is nothing but a "/fragment" being typed.
const WHOLE_SLASH = /^\s*\/[A-Za-z0-9:_-]*\s*$/;

const SHARED_TEXT_ONLY = "Only text can be sent to a shared tab.";

// How many trailing lines of a service's pane to pull into the draft when its
// "@" mention is picked — enough to carry a stack trace, capped so a chatty
// service can't bury the prompt (or the agent's context).
const MENTION_LOG_LINES = 200;
const NO_PROMPT: SendPrompt = { text: "", imageCount: 0 };

interface ComposerLook {
  strip: string;
  ring: string;
  box: string;
  field: string;
  placeholder: string;
  font?: string;
  lineHeight?: number;
}
// A pane's input sits in a strip under its terminal, in the terminal's font. A
// launchpad's (launch) keeps the launchpad's own size and the app's font, so its
// box doesn't change when an agent is picked; the ring's pixel is taken back.
const PANE_LOOK: ComposerLook = {
  strip: "border-t border-[var(--composer-border)] bg-[var(--terminal-bg)] px-3 pb-1 pt-2",
  ring: "",
  box: "",
  field: "min-h-[24px] px-3.5 py-1.5",
  placeholder: "left-3.5 right-3.5 top-1.5",
  font: TERMINAL_FONT_FAMILY,
  lineHeight: 1.5,
};
const LAUNCH_LOOK: ComposerLook = {
  strip: "",
  ring: "-m-px",
  box: "pb-1",
  field: FIELD_SIZE_CLASS,
  placeholder: `right-3 ${PLACEHOLDER_SPOT_CLASS}`,
};
const NO_VARIANTS: string[] = [];


// "/lpm-memory " (Claude) or "$lpm-memory " (Codex skill mention) with a
// partial session id at the caret — completes the invocation's argument from
// the project's memory sessions. The invocation can sit anywhere in the prompt
// (see SLASH_TRIGGER), so the same boundary rule applies here.
const MEMORY_ARG_TRIGGER = /(?:^|[\s￼])[/$]lpm-memory[ \t]+([a-z0-9-]*)$/i;

// Where an attachment was saved; null when it couldn't be, "told" when that was
// already said.
type SavedPath = { path: string } | "told" | null;

// `stay`: the chat isn't scrolled down to the prompt. `now`: Claude at work takes it
// at once, not after its turn.
type SendHow = { stay?: boolean; now?: boolean };

function sameTabView(a: ComposerTabView[], b: ComposerTabView[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((t, i) => t.id === b[i].id && t.label === b[i].label);
}

export function TerminalComposer({ terminalId, historyKey, projectName, shown, focused, targetLabel, agent, agentStarted, terminals, session, cwd, launchCmd, actionName, fontSize, canFork, onFork, canForkCopy, onForkCopy, onSubmit, onFocusTerminal, inChat = false, takesAnyDrop = false, agentAsks = () => !!readAgentDialog(terminalId), agentWaiting = false, agentWorking = false, onRunInDuplicates, onOpenMemorySession, memory, onDetachMemory, guest = false, launch }: TerminalComposerProps) {
  // A remote (peer) terminal runs on another machine, so an attachment is
  // uploaded to the host at attach time and the chip holds the host-valid path
  // that comes back — images via UploadClipboardImageForTerminal, any other file
  // via UploadFileForTerminal (which keeps its basename). The slug carries into
  // every later read of those host paths — chip thumbnails, the hover preview,
  // the lightbox — since the host is the only machine they exist on.
  const peerSlug = peerSlugOf(terminalId);
  const isRemotePeer = peerSlug !== null;
  const launching = launch !== undefined;
  // The input reads better slightly larger than the terminal text it feeds.
  const inputFontSize = launching ? fontSize : composerFontSize(fontSize);
  const look = launching ? LAUNCH_LOOK : PANE_LOOK;
  // `blank` drives the placeholder (no content at all); `disabled` drives the
  // send button (nothing but whitespace).
  const [blank, setBlank] = useState(true);
  const [disabled, setDisabled] = useState(true);
  // The message's first character: a "!" an agent may run as a shell command.
  const [lead, setLead] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<
    | { kind: "image"; path: string; gone: boolean; rect: DOMRect }
    | { kind: "memory"; id: string; rect: DOMRect }
    | { kind: "chip"; text: string; spec: ChipSpec; rect: DOMRect }
    | null
  >(null);
  // The composer's images, in chip order, and the one opened full-window; null when closed.
  const [lightbox, setLightbox] = useState<{ paths: string[]; start: number } | null>(null);
  // The AI rewrite of this tab's prompt, running or answered (drives the busy
  // UI), or null. Held outside the composer under the tab's lasting key, so one
  // started before the composer was swapped out, or before the whole project
  // view was rebuilt around a new terminal id, is found again here.
  const rewrite = useComposerRewrite(historyKey);
  const asked = useConversationAsked(historyKey);
  const [actionsModalOpen, setActionsModalOpen] = useState(false);
  const [pickLoads] = useState(createPickLoads);
  // The prompts whose send is waiting for an "@" pick to load or a picture to be saved.
  const [heldPrompts, setHeldPrompts] = useState<string[]>([]);
  // Slash-command autocomplete: open state, highlighted row, the filtered list,
  // and the caret rect the popover anchors to.
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashItems, setSlashItems] = useState<SlashCommand[]>([]);
  const [slashRect, setSlashRect] = useState<DOMRect | null>(null);
  // "@" mention autocomplete (projects, duplicates, and files under the
  // terminal's cwd): open state, highlighted row, the filtered list, and the
  // caret rect the popover anchors to.
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionItems, setMentionItems] = useState<MentionItem[]>([]);
  // What the open mention menu lists: the matches for what's typed after the
  // trigger, or the rows of the group drilled into.
  const slashShown = useRef("");
  const mentionShown = useRef<{ frag: string; group: MentionItem | null }>({ frag: "", group: null });
  // Nothing matched what's typed, but another project's files may still be on their way.
  const mentionAwaited = useRef(false);
  const [mentionRect, setMentionRect] = useState<DOMRect | null>(null);
  // What the open mention menu completes: an "@" reference or the session-id
  // argument of "/lpm-memory". Same menu, keyboard nav, and anchor in both.
  const [mentionMode, setMentionMode] = useState<"at" | "cmdArg">("at");
  // Ghost argument-hint shown after a completed "/command "; positioned at the
  // caret (and sized to the caret's line height so it sits on the text baseline),
  // relative to the composer box.
  const [hint, setHint] = useState<{ text: string; left: number; top: number; height: number } | null>(null);
  // The field is locked while a rewrite is out; read from the store, not the
  // render, so a callback from an earlier render still sees it.
  const rewriting = () => composerRewriteOf(historyKey) !== null;
  const ai = useAIPicker(shown, projectName);
  const enabledActions = useEnabledComposerActions();
  // The CLI running in the target terminal, derived from its launch command. The
  // slash menu only appears when this resolves (a terminal actually running an
  // agent); plain shells get no menu. Commands load lazily on focus.
  const slashCli = detectAICLI(launchCmd);
  const agentName = session?.provider ?? slashCli ?? "";
  const agentStop = useAgentStop(terminalId, historyKey, agentWorking, inChat && session?.provider === "claude", agentName, (sent) =>
    rememberSent(typedMessage(sent.text), sent.images),
  );
  const projectIsRemote = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.isRemote ?? false);
  const projectChipLookup = useCallback(() => projectMentionChipsFor(useAppStore.getState().projects), []);
  const chipFieldMentions = useCallback(
    (editor: HTMLElement) => {
      chipMentions(editor, { projects: projectChipLookup(), saved: rememberedChips(terminalId) });
    },
    [terminalId, projectChipLookup],
  );
  const rememberAsChip = useCallback(
    (chip: Captured | null) => {
      if (chip) rememberChip(terminalId, chip.text, chip.spec);
    },
    [terminalId],
  );
  // lpm skills are the user's own: a guest at a shared tab doesn't get them.
  const lpmProject = guest ? null : projectName;
  const todoList = useMemo(() => todoListName(projectName), [projectName]);
  const {
    filter: filterSlash,
    isCommand: isSlashCommand,
    argumentHintFor,
    noteSent: noteSlashSent,
    refresh: refreshSlash,
    lpmLists,
  } = useSlashCommands(slashCli, cwd, focused, lpmProject);
  const lpmRun = useLpmCommandRun(lpmProject, lpmLists);
  const videoListed = useMemo(() => isSlashCommand(VIDEO_SKILL), [isSlashCommand]);
  const answer = useComposerAnswer({
    terminalId,
    cli: slashCli,
    cwd,
    listed: videoListed,
    local: !isRemotePeer && !projectIsRemote,
    guest,
    ssh: projectIsRemote,
    wsl: wslDistroOf(cwd) !== null,
    project: lpmProject,
  });
  const askAnswer = useComposerAskAnswer(terminalId, historyKey, (text, images) => buildPayloadForHere(text, images));
  const askChoice = useComposerAskChoice(terminalId, agent || "the agent");
  // An answer to the agent's question goes into the question now: it isn't kept
  // for later, sent elsewhere or run in copies.
  const prompting = !guest && !askAnswer.target;
  // Kept for later or for when the agent is done, which takes a running one.
  const canQueue = prompting && !launching;
  // The agent whose own chat shows over this tab's: a message for one at work
  // goes through Claude, the only one that can pass it on.
  const openAgent = useOpenAgent(inChat ? terminalId : "");
  const forwardTo = openAgent?.working && session?.provider === "claude" ? openAgent.name : undefined;
  // Every way a prompt goes out from the input: to the agent open through
  // Claude, or in the mode picked.
  const wrapPrompt = useCallback(
    (text: string) => (forwardTo ? forwardedTo(forwardTo, text) : answer.wrap(text)),
    [forwardTo, answer.wrap],
  );
  // Video on with nothing typed: Send asks for a video about one of these.
  const videoIdle = answer.kind === "video" && disabled;
  const videoSubjects = useVideoSubjects(videoIdle, cwd, projectName);
  // Only Claude Code and Codex can be re-pointed at another model mid-session,
  // so only their terminals get the model switcher in the button row.
  const switchCli = launching ? null : switchableCLI(slashCli);
  const modelPick = useAgentModelPicks((s) => s.byTerminal[terminalId]) ?? EMPTY_PICK;
  const modelName = useAgentModelName(terminalId, modelPick.model);
  const modelSwitch = useAgentModelSwitch({
    terminalId,
    projectName,
    cli: switchCli,
    session: session ?? null,
    submit: (text) => onSubmit(text),
  });
  // "@" mentions work in every terminal composer, not just agent terminals — the
  // referenced text is useful to any CLI — except while the shell itself sits at
  // its prompt: it would take "@README.md" as a literal file name. They load only
  // while the composer is focused, so a background tab still pays nothing for
  // the tree walk / git call.
  const shellAtPrompt = useTerminalCommands((s) => s.atPrompt[terminalId] === true);
  const {
    items: memorySessions,
    byId: memorySessionById,
    enabled: memoryAvailable,
    reload: reloadMemorySessions,
  } = useMemorySessions(projectName, focused);
  const memorySessionIds = useMemo(
    () => new Set(memorySessions.map((s) => s.insert)),
    [memorySessions],
  );
  // The memory submenu: a save-this-conversation action first (empty insert =
  // the bare invocation, which the skill treats as "record work done so far"),
  // then the sessions to continue. The cmdArg completion keeps using the plain
  // session list — an argument slot has no use for the save action.
  const memoryMenuItems = useMemo<MentionItem[]>(
    () => [
      {
        kind: "memory-save",
        label: "Remember this conversation",
        insert: "",
      },
      ...memorySessions,
    ],
    [memorySessions],
  );
  // Memory rides the bare "@" menu as one drill-in group row for every local
  // project's composer — NOT gated on CLI detection, since agents are often
  // launched by typing `claude`/`codex` into a plain terminal, where startCmd
  // reveals nothing. The insertion picks the form from what IS known: "/" for
  // a detected Claude terminal, the "$" skill mention otherwise. The row folds
  // the save action plus every session, so it shows even with no sessions yet.
  const memoryMentionItems = useMemo<MentionItem[]>(
    () =>
      memoryAvailable
        ? [
            {
              kind: "memory",
              label: "Memory",
              insert: "memory",
              detail:
                memorySessions.length > 0
                  ? `${memorySessions.length} session${memorySessions.length === 1 ? "" : "s"} ›`
                  : "›",
              children: memoryMenuItems,
            },
          ]
        : [],
    [memoryAvailable, memorySessions, memoryMenuItems],
  );
  const { filter: filterMentions, refresh: refreshMentions, readFor: readMentionsFor } = useMentions(
    cwd,
    projectName,
    terminals,
    terminalId,
    focused,
    memoryMentionItems,
    memorySessions,
  );
  const editorRef = useRef<HTMLDivElement>(null);
  const refineSelection = useRefineSelection(editorRef);
  const expand = useComposerExpand(editorRef);
  const measureField = expand.measure;
  const containerRef = useRef<HTMLDivElement>(null);
  const hoverChip = useRef<HTMLElement | null>(null);
  const history = useRef<ComposerHistoryEntry[]>([]);
  // Open prompt tabs and the id of the one currently in the editor. The active
  // tab's editing state lives in the refs below (and the editor DOM); the others
  // hold their serialized snapshot until switched to.
  const tabs = useRef<ComposerInputTab[]>([]);
  const activeId = useRef("");
  const activeTab = useCallback(() => tabs.current.find((t) => t.id === activeId.current), []);
  const takeDictated = useDictatedDrafts(editorRef, activeId, terminalId);
  const liveWords = useLiveWords(editorRef);
  // Reactive mirror of `tabs`/`activeId` that drives the tab strip. Labels are
  // only filled while the strip is shown (2+ tabs) so single-tab typing — the
  // common case — never re-renders this component (see refreshTabView).
  const [tabView, setTabView] = useState<ComposerTabView[]>([]);
  const [activeTabId, setActiveTabId] = useState("");
  const savingImages = useSavingImages(activeTabId);
  // The to-do the prompt on screen was put here for (todoTab.ts).
  const [todoHere, setTodoHere] = useState<string | null>(null);
  const [editedHere, setEditedHere] = useState<EditedTiming | undefined>();
  // The scheduled prompt whose words are on screen to be changed.
  const [editingHere, setEditingHere] = useState<string | null>(null);
  // Lets go of a to-do a prompt held, unless `ties` hold it still.
  const releaseTodo = useCallback(
    (held: string | undefined, ties: PromptTies) => {
      if (held && held !== ties.todoId) todoLeftTab(held, terminalId);
    },
    [terminalId],
  );
  // Gives a prompt what it stands for, letting go of what it stood for before:
  // one cleared or closed unsent no longer holds its to-do.
  const tie = useCallback(
    (tab: ComposerInputTab, ties: PromptTies = {}) => {
      releaseTodo(tab.todoId, ties);
      if (tab.editing && tab.editing !== ties.editing) void holdForEdit(tab.editing, false).catch(() => {});
      Object.assign(tab, tiesOf(ties));
    },
    [releaseTodo],
  );
  // A prepared prompt gone or replaced where it was parked, with the draft
  // recall stepped off in it.
  const letGoOf = useCallback(
    (tab: ComposerInputTab, ties: PromptTies = {}) => {
      tie(tab, ties);
      releaseTodo(tab.stash?.todoId, ties);
      tab.histIdx = -1;
      tab.stash = null;
    },
    [tie, releaseTodo],
  );
  // Its to-do, off a prompt that leaves here sent.
  const takeTodo = (id: string): string | undefined => {
    const tab = tabs.current.find((t) => t.id === id);
    const todoId = tab?.todoId;
    if (tab) tab.todoId = undefined;
    return todoId;
  };
  // The saved draft it was opened from, read before a send is waited on: another
  // prompt may be in its place by the time it's gone.
  const draftOf = (id: string) => tabs.current.find((t) => t.id === id)?.draftId;
  useDraftReplaced(editorRef, () => {
    const tab = tabs.current.find((t) => t.id === activeId.current);
    if (tab) tab.draftId = undefined;
  });
  // A step of its own, so ⌘Z makes the prompt the to-do again.
  const detachTodo = () => {
    const tab = activeTab();
    commitUndo();
    if (tab) tie(tab, { ...tab, todoId: undefined });
    syncState();
    commitUndo();
  };
  // -1 means "the live draft"; 0..n-1 index into history, newest first.
  const histIdx = useRef(-1);
  // The draft recall stepped off, held until the cursor returns to -1.
  const histStash = useRef<ComposerStash | null>(null);
  // The field's words are the live draft now. The one recall stepped off is let
  // go, and its to-do with it unless `ties` still hold it.
  const leaveRecall = useCallback(
    (ties: PromptTies = {}) => {
      const held = histStash.current?.todoId;
      histIdx.current = -1;
      histStash.current = null;
      releaseTodo(held, ties);
    },
    [releaseTodo],
  );
  // The ring a walk steps through, taken as it leaves the live draft so prompts
  // sent elsewhere in the project meanwhile don't shift it under the cursor.
  const walk = useRef<ComposerHistoryEntry[] | null>(null);
  const projectRecall = useProjectRecall(projectName, historyKey, !guest && (focused || !launching));
  // [Image #N] index -> local file path, swapped back in when the draft is sent.
  const imagePaths = useRef<Map<number, string>>(new Map());
  const imgCounter = useRef(0);
  const normalizePending = useRef(false);
  // Prompt ids whose send is mid-flight (image upload). Guards send() against
  // re-entry so a second Enter on the same tab can't double-deliver it, while
  // still letting a different prepared prompt be sent in the meantime.
  // Each keeps the text it is sending, to tell apart what is typed meanwhile.
  const sending = useRef<Map<string, string>>(new Map());
  // Read by the show effect (keyed on `shown`) so it doesn't re-run on focus
  // changes — clicking a pane's terminal must not steal focus into its input.
  const focusedRef = useRef(focused);
  focusedRef.current = focused;

  // Bidirectional draft sync with a paired phone. The active tab's text is pushed
  // (debounced) to the Mac hub, which fans it out; an inbound phone-typed draft is
  // written back into the editor. `remoteEcho` holds back the echo of a draft we
  // just applied, and `lastLocalEditAt` lets a locally-typing user win over a
  // racing remote apply.
  const remoteDraftTimer = useRef<number | null>(null);
  const pendingRemoteDraft = useRef<{ text: string; todoId?: string } | null>(null);
  const [remoteEcho] = useState(() => new RemoteDraftEcho());
  const lastLocalEditAt = useRef(0);
  const flushRemoteDraft = useCallback(() => {
    if (remoteDraftTimer.current !== null) {
      clearTimeout(remoteDraftTimer.current);
      remoteDraftTimer.current = null;
    }
    const draft = pendingRemoteDraft.current;
    if (draft === null) return;
    pendingRemoteDraft.current = null;
    void RemoteSetComposerDraft(terminalId, draft.text, draft.todoId).catch(() => {});
  }, [terminalId]);
  const pushRemoteDraft = useCallback(
    (text: string, todoId?: string) => {
      if (isRemotePeer || launching) return;
      if (!remoteEcho.sends(text, todoId)) return;
      lastLocalEditAt.current = Date.now();
      pendingRemoteDraft.current = { text, todoId };
      if (remoteDraftTimer.current !== null) clearTimeout(remoteDraftTimer.current);
      remoteDraftTimer.current = window.setTimeout(flushRemoteDraft, 250);
    },
    [isRemotePeer, launching, flushRemoteDraft, remoteEcho],
  );

  // Give each attachment chip its resting look (lazily). An image chip loads its
  // thumbnail from the shared cache; any other file is re-skinned to a filename +
  // type glyph. A chip is marked once handled (`thumb`) so repeated syncState
  // calls are cheap; a thumbnail load that fails leaves the placeholder glyph and
  // isn't retried. Fresh drops are styled at registerImagePath; this covers chips
  // rebuilt from a draft/history token, which only carry their path here.
  const hydrateChips = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const relabel = () =>
      relabelImageChips(editor, (chip) => isImagePath(imagePaths.current.get(Number(chip.dataset.img)) ?? ""));
    editor.querySelectorAll<HTMLElement>("[data-img]").forEach((chip) => {
      if (chip.dataset.thumb) return;
      const token = Number(chip.dataset.img);
      const path = imagePaths.current.get(token);
      if (!path) {
        const kind = savingKind(activeId.current, token);
        if (kind) markSavingChip(chip, kind);
        return;
      }
      clearSavingChip(chip);
      if (!isImagePath(path)) {
        chip.dataset.thumb = "file";
        renderFileChip(chip, path);
        // A dropped folder has no extension to tell it by; ask this Mac (a peer
        // chip's path lives on the host, so it keeps the file glyph).
        if (!peerSlug) {
          void FileExists(path)
            .then((isFile) => (isFile ? false : ListDirs(path).then(() => true)))
            .then((isDir) => {
              if (isDir && chip.isConnected) renderFolderChip(chip);
            })
            .catch(() => {});
        }
        return;
      }
      chip.dataset.thumb = "pending";
      loadImageDataUrl(path, peerSlug)
        .then((url) => {
          if (chip.isConnected) setChipThumbnail(chip, url);
        })
        .catch(async () => {
          chip.dataset.thumb = "failed";
          if (!(await pictureGone(path, peerSlug)) || !editor.contains(chip)) return;
          markGoneChip(chip);
          relabel();
        });
    });
    relabel();
  }, [peerSlug]);

  // Push the current tab set into the reactive mirror. Labels are computed only
  // when the strip is visible (2+ tabs); a lone tab carries an empty label so its
  // per-keystroke text changes never produce a new view and never re-render.
  const reportUnsent = useReportUnsentText(terminalId, isRemotePeer, guest);
  const refreshTabView = useCallback(() => {
    const list = tabs.current;
    const unsent = list.some((t) => t.text.trim() !== "");
    reportUnsent(unsent);
    setComposerWriting(terminalId, unsent);
    const multi = list.length > 1;
    const next = list.map((t) => ({ id: t.id, label: multi ? previewLabel(t.text, t.imagePaths) : "" }));
    setTabView((prev) => (sameTabView(prev, next) ? prev : next));
    setActiveTabId(activeId.current);
    const here = list.find((t) => t.id === activeId.current);
    setTodoHere(here?.todoId ?? null);
    setEditedHere(here?.edited);
    setEditingHere(here?.editing ?? null);
  }, [reportUnsent, terminalId]);

  // Swap a stored tab into the live editor + refs, making it the active one.
  const loadTab = useCallback((tab: ComposerInputTab) => {
    const editor = editorRef.current;
    if (!editor) return;
    imagePaths.current = new Map(tab.imagePaths);
    imgCounter.current = tab.imgCounter;
    histIdx.current = tab.histIdx;
    histStash.current = tab.stash;
    activeId.current = tab.id;
    setEditorContent(editor, tab.text);
    chipFieldMentions(editor);
    setBlank(isEditorEmpty(editor));
    setDisabled(serializeEditor(editor).trim() === "");
    setLead(serializeEditor(editor).slice(0, 1));
    setPreview(null);
    placeCaretAtEnd(editor);
    hydrateChips();
  }, [hydrateChips, chipFieldMentions]);

  // Restore this terminal's saved draft on mount (the composer is remounted per
  // terminal), then focus it — so switching terminals brings back what you'd
  // typed and puts the cursor in the input. useLayoutEffect so the restored text
  // is painted in one frame (no empty-with-placeholder flash).
  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const draft = loadComposerDraft(terminalId, historyKey);
    if (draft && draft.tabs.length > 0) {
      tabs.current = draft.tabs;
      history.current = draft.history.slice();
      const active = draft.tabs.find((t) => t.id === draft.activeTabId) ?? draft.tabs[0];
      loadTab(active);
    } else {
      const tab = createInputTab();
      tabs.current = [tab];
      activeId.current = tab.id;
    }
    refreshTabView();
    if (focused) editor.focus();
    // Mount-only: the composer is keyed by terminalId, so a new terminal == a
    // fresh mount; terminalId never changes within one instance.
  }, []);

  const focusAtEnd = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    placeCaretAtEnd(editor);
  }, []);

  // Re-show after a glance at a service/browser tab or a switch to another
  // project (no remount, since the composer stays pinned to the last terminal)
  // should refocus the input too.
  const wasShown = useRef(shown);
  useLayoutEffect(() => {
    if (shown && !wasShown.current && focusedRef.current) focusAtEnd();
    wasShown.current = shown;
  }, [shown, focusAtEnd]);

  useAgentAskFocus({
    terminalId,
    asking: agentWaiting,
    shown,
    drafting: !blank,
    input: editorRef,
    focusTerminal: onFocusTerminal,
  });

  useEffect(() => {
    return () => {
      if (remoteDraftTimer.current !== null) clearTimeout(remoteDraftTimer.current);
    };
  }, []);

  const dismissPreview = useCallback(() => {
    hoverChip.current = null;
    setPreview(null);
  }, []);

  // The popover is anchored to a rect captured at hover time, so anything that
  // moves the chip without a re-hover (window resize, or a composer relayout
  // from a pane-splitter drag / field growth that a ResizeObserver catches but
  // a window resize event does not) would leave it floating. Dismiss on both.
  useEffect(() => {
    if (!preview) return;
    window.addEventListener("resize", dismissPreview);
    let primed = false;
    const ro = new ResizeObserver(() => (primed ? dismissPreview() : (primed = true)));
    if (containerRef.current) ro.observe(containerRef.current);
    return () => {
      window.removeEventListener("resize", dismissPreview);
      ro.disconnect();
    };
  }, [preview, dismissPreview]);

  // Recompute the placeholder/disabled state and forget image paths whose chip
  // has been deleted, so the map never outlives what's actually in the field.
  // `prunePaths` is false only for a cut, whose removed chip must keep its path
  // alive so pasting its "[Image #N]" token back rebuilds the image.
  const syncState = useCallback((prunePaths = true) => {
    const editor = editorRef.current;
    if (!editor) return;
    const value = serializeEditor(editor);
    const blankNow = isEditorEmpty(editor);
    setBlank(blankNow);
    setDisabled(value.trim() === "");
    setLead(value.slice(0, 1));
    // An empty field can't be a completed "/command " line, so drop any lingering
    // ghost argument-hint. Without this a programmatic clear (send, recall-to-empty)
    // leaves the hint painted over the reappearing placeholder.
    if (blankNow) setHint(null);
    if (prunePaths) {
      const present = presentImageTokens(editor);
      noteSavingChips(activeId.current, new Set([...present].filter((n) => !imagePaths.current.has(n))));
      for (const n of imagePaths.current.keys()) {
        if (!present.has(n)) imagePaths.current.delete(n);
      }
    }
    // Any deletion path (keyboard, select+delete, cut, send) ends here; if the
    // hovered chip is gone, drop its now-orphaned preview.
    if (hoverChip.current && !hoverChip.current.isConnected) {
      hoverChip.current = null;
      setPreview(null);
    }
    // Mirror the live editor into the active tab, then persist the whole draft so
    // every prepared prompt survives a terminal switch.
    const active = activeTab();
    if (active) {
      if (value.trim() === "") tie(active, { editing: active.editing });
      active.text = value;
      active.imagePaths = new Map(imagePaths.current);
      active.imgCounter = imgCounter.current;
      active.histIdx = histIdx.current;
      active.stash = histStash.current;
    }
    saveComposerDraft(
      terminalId,
      {
        tabs: tabs.current,
        activeTabId: activeId.current,
        history: history.current,
      },
      historyKey,
    );
    // Mirror the active tab's text to a paired phone (debounced; suppressed when it
    // matches a draft we just applied from the phone, to avoid a feedback loop).
    pushRemoteDraft(value, active?.todoId);
    refreshTabView();
    hydrateChips();
    measureField();
  }, [activeTab, terminalId, historyKey, refreshTabView, hydrateChips, pushRemoteDraft, tie, measureField]);

  // Apply an inbound remote draft (typed on the phone) to the live editor. Dropped
  // when the user is actively typing here (focused and edited within 1.5s) so the
  // local typist wins; otherwise the text is swapped in and the caret parked at the
  // end. syncState re-parks the draft; its push is held back by remoteEcho.
  useEffect(() => {
    return subscribeRemoteDraft(terminalId, (text: string) => {
      const editor = editorRef.current;
      if (!editor) return;
      const focusedHere = document.activeElement === editor;
      if (focusedHere && Date.now() - lastLocalEditAt.current < 1500) return;
      const held = activeTab()?.todoId;
      remoteEcho.applied(text, text.trim() === "" ? undefined : held);
      if (text === serializeEditor(editor)) return;
      leaveRecall();
      setEditorContent(editor, text);
      chipFieldMentions(editor);
      setPreview(null);
      placeCaretAtEnd(editor);
      syncState();
    });
  }, [activeTab, terminalId, syncState, chipFieldMentions, remoteEcho, leaveRecall]);

  // Take in a prompt moved here from another composer. It never displaces what is
  // in the field: it arrives as its own prepared prompt, and only becomes the one
  // on screen when the user isn't mid-sentence in this one.
  useEffect(() => {
    return subscribeInboundPrompt(terminalId, (text: string, images: Record<string, string>, ties?: PromptTies) => {
      const editor = editorRef.current;
      if (!editor) return;
      // Read before syncState, which stamps the same clock for its own push.
      const typingHere = document.activeElement === editor && Date.now() - lastLocalEditAt.current < 1500;
      // Park the visible prompt first, exactly as opening a new input does, so
      // nothing typed here is lost by the arrival.
      syncState();
      const tab = tabFromPrompt(text, images, ties);
      const blank = isLoneBlank(tabs.current);
      // The field also isn't ours to swap while an action is rewriting it.
      const swap = (blank || !typingHere) && !rewriting();
      if (swap && blank) tabs.current = [tab];
      else tabs.current.push(tab);
      if (swap) loadTab(tab);
      refreshTabView();
      syncState();
    });
  }, [terminalId, syncState, loadTab, refreshTabView]);

  // After a caret move, WebKit may have injected stray chars around a chip. Clean
  // them in a rAF (before the next paint, so no flash; coalesced across repeats)
  // rather than reacting to input — caret navigation fires no input event.
  const scheduleNormalize = useCallback(() => {
    if (normalizePending.current) return;
    normalizePending.current = true;
    requestAnimationFrame(() => {
      normalizePending.current = false;
      const editor = editorRef.current;
      if (!editor) return;
      const sel = window.getSelection();
      if (!sel || !sel.isCollapsed) return;
      if (normalizeComposer(editor)) syncState();
    });
  }, [syncState]);

  // Switch the editor to another prepared prompt. syncState() first commits the
  // visible tab's edits so nothing typed is lost on the swap.
  const switchTab = useCallback(
    (id: string) => {
      if (id === activeId.current || rewriting()) return;
      syncState();
      const target = tabs.current.find((t) => t.id === id);
      if (!target) return;
      loadTab(target);
      editorRef.current?.focus();
      syncState();
    },
    [syncState, loadTab],
  );

  // Open a fresh empty prompt and switch to it, parking the current draft in its
  // own tab so the user can prepare several and send them one at a time.
  const addTab = useCallback(() => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    syncState();
    const tab = createInputTab();
    tabs.current.push(tab);
    loadTab(tab);
    editor.focus();
    syncState();
  }, [syncState, loadTab]);

  // Drop the tab at `idx`; if it was the visible one, adopt the tab to its left
  // (or the new first tab when the leftmost was closed) so closing walks toward
  // the start of the strip, not the end.
  const removeTabAt = useCallback(
    (idx: number, wasActive: boolean) => {
      const [gone] = tabs.current.splice(idx, 1);
      if (gone) letGoOf(gone);
      if (wasActive) loadTab(tabs.current[Math.max(0, idx - 1)]);
    },
    [loadTab, letGoOf],
  );

  // Discard a prepared prompt. The last tab can't be closed (the strip hides at
  // one tab). Closing the active tab moves to its neighbor and pulls focus;
  // closing a background tab leaves the editor (and whatever owns focus) untouched.
  const closeTab = useCallback(
    (id: string) => {
      if (tabs.current.length <= 1 || rewriting()) return;
      const idx = tabs.current.findIndex((t) => t.id === id);
      if (idx === -1) return;
      const wasActive = id === activeId.current;
      const closed = { ...tabs.current[idx], imagePaths: new Map(tabs.current[idx].imagePaths) };
      removeTabAt(idx, wasActive);
      if (wasActive) editorRef.current?.focus();
      syncState();
      announceClosedPrompt(terminalId, historyKey, closed, idx);
    },
    [syncState, removeTabAt, terminalId, historyKey],
  );

  // Apply a drag-reorder from the strip: rebuild `tabs.current` in the given id
  // order, then persist. The active tab is tracked by id, so reordering never
  // changes which prompt is in the editor — only the row order moves.
  const reorderTabs = useCallback(
    (ids: string[]) => {
      const byId = new Map(tabs.current.map((t) => [t.id, t]));
      const next = ids.map((id) => byId.get(id)).filter((t): t is ComposerInputTab => !!t);
      if (next.length !== tabs.current.length) return;
      tabs.current = next;
      syncState();
    },
    [syncState],
  );

  const registerImagePath = useCallback((path: string): HTMLSpanElement => {
    const n = (imgCounter.current += 1);
    imagePaths.current.set(n, path);
    const chip = createImageChip(n);
    if (!isImagePath(path)) renderFileChip(chip, path);
    return chip;
  }, []);

  // Upload one image (raw bytes + mime) to the host and return its path there,
  // or null on failure/oversize. Shared by pasted/dropped blobs and Finder-path
  // reads. Seeding the shared cache under that path means every reader of it — its
  // chip, the hover preview, the lightbox — shows the bytes we just sent instead
  // of asking the host for pixels this Mac already holds.
  const uploadPeerImage = useCallback(
    async (b64: string, mimeType: string, rawBytes: number): Promise<SavedPath> => {
      if (rawBytes > PEER_UPLOAD_MAX_BYTES) {
        toast.error(`Image too large to send to a remote ${MACHINE.noun} (max 8 MB)`);
        return "told";
      }
      try {
        const hostPath = await UploadClipboardImageForTerminal(terminalId, b64, mimeType);
        if (typeof hostPath !== "string" || !hostPath) return null;
        seedImageDataUrl(hostPath, peerSlug, `data:${mimeType};base64,${b64}`);
        return { path: hostPath };
      } catch {
        return null;
      }
    },
    [terminalId, peerSlug],
  );

  const saveImageBlob = useCallback(
    async (blob: Blob): Promise<SavedPath> => {
      const b64 = await blobToBase64(blob);
      if (!b64) return null;
      const mime = blob.type || "image/png";
      if (isRemotePeer) return uploadPeerImage(b64, mime, blob.size);
      try {
        const path = await SaveClipboardImage(b64, mime);
        return typeof path === "string" && path ? { path } : null;
      } catch (err) {
        showImageSaveError(err, "Couldn't add the image");
        return "told";
      }
    },
    [isRemotePeer, uploadPeerImage],
  );

  // Bracketed in two undo steps (commitUndo touches only refs, so the stale
  // closure is safe): programmatic insertion fires no input event, and without
  // its own step a paste that is then cut nets back to the undo base and ⌘Z
  // has nothing to restore.
  const insertItems = useCallback(
    (items: Array<HTMLElement | string>, separate = true) => {
      const editor = editorRef.current;
      if (!editor || items.length === 0) return;
      commitUndo();
      insertItemsAtCaret(editor, items, separate);
      leaveRecall();
      syncState();
      commitUndo();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- commitUndo is ref-only
    [syncState],
  );

  // A file mentioned from the Files tab lands at the caret, spaced off the word
  // before it, the way the footer's memory pick does; a quote from the terminal
  // goes on lines of its own, and so does a pick from the browser with its picture.
  useEffect(() => {
    return subscribeComposerInsert(terminalId, (text: string, block: boolean, images: Record<string, string>) => {
      const editor = editorRef.current;
      if (!editor) return;
      if (block && text.startsWith(">")) rememberAsChip(quoteChip(text.replace(/\n+$/, "")));
      if (Object.keys(images).length > 0) {
        const lead = block ? blockBreak(editor) : "";
        insertItems(payloadToItems({ text: lead + text, images }, registerImagePath), false);
        return;
      }
      if (block) insertBlockAtCaret(editor, text);
      else if (!insertSpacedAtCaret(editor, text)) return;
      leaveRecall();
      normalizeComposer(editor);
      chipFieldMentions(editor);
      syncState();
    });
  }, [terminalId, syncState, insertItems, registerImagePath, rememberAsChip, chipFieldMentions]);

  useEffect(() => subscribeComposerFocus(terminalId, focusAtEnd), [terminalId, focusAtEnd]);

  // Attachments that take a moment to save or upload: each has its chip at the
  // caret at once, which turns into the picture when it's ready. One that fails
  // takes its chip along and says so, so it never vanishes without feedback.
  const addSaving = useCallback(
    (kind: SavingKind | ((i: number) => SavingKind), saves: Array<() => Promise<SavedPath>>) => {
      if (guest) {
        toast.error(SHARED_TEXT_ONLY);
        return;
      }
      const tabId = activeId.current;
      const kinds = saves.map((_, i) => (typeof kind === "string" ? kind : kind(i)));
      const tokens = saves.map(() => (imgCounter.current += 1));
      beginSaving(tabId, tokens, (token) => kinds[tokens.indexOf(token)]);
      insertItems(tokens.map((token, i) => createSavingChip(token, kinds[i])));
      void Promise.all(
        saves.map(async (save, i) => {
          const saved = await save().catch(() => null);
          const path = saved && saved !== "told" ? saved.path : null;
          const wanted = endSaving(tabId, tokens[i], path, () =>
            deliverSavedImage(terminalId, historyKey, tabId, tokens[i], path),
          );
          return !saved && wanted;
        }),
      ).then((untold) => {
        const failed = untold.filter(Boolean).length;
        if (failed > 0) toast.error(failed === 1 ? "Couldn't add attachment" : `Couldn't add ${failed} attachments`);
      });
    },
    [guest, insertItems, terminalId, historyKey],
  );
  const addImageBlobs = useCallback(
    (blobs: Blob[]) => addSaving("image", blobs.map((blob) => () => saveImageBlob(blob))),
    [addSaving, saveImageBlob],
  );

  useEffect(
    () =>
      subscribeTabEvents(terminalId, {
        restored: (tab, index) => {
          if (rewriting()) {
            tabs.current.splice(index, 0, tab);
            syncState();
            return;
          }
          syncState();
          tabs.current = withTabBack(tabs.current, tab, index);
          loadTab(tab);
          editorRef.current?.focus();
          syncState();
        },
        imageSaved: (tabId, token, path) => {
          const editor = editorRef.current;
          const tab = tabs.current.find((t) => t.id === tabId);
          if (!editor || !tab) return;
          if (tabId !== activeId.current) settleTabImage(tab, token, path);
          else if (!imagePaths.current.has(token)) {
            if (path) imagePaths.current.set(token, path);
            else {
              const chip = editor.querySelector<HTMLElement>(`[data-img="${token}"]`);
              if (chip) removeChip(chip);
            }
          }
          syncState();
        },
      }),
    [terminalId, syncState, loadTab],
  );

  // Every dropped/pasted file becomes a chip — an image shows a thumbnail, any
  // other file its name + a type glyph. On send each chip resolves to its path
  // (shell-quoted, and scp-uploaded for a remote pane) via UploadAndQuoteForTerminal,
  // so the path is never pasted in as raw, leakable text.
  const insertFilePaths = useCallback(
    (paths: string[]) => insertItems(paths.map(registerImagePath)),
    [insertItems, registerImagePath],
  );
  const attachFiles = useComposerAttach({
    editorRef,
    promptId: () => activeId.current,
    locked: rewriting,
    add: (paths) => (isRemotePeer ? addPeerLocalFiles(paths) : insertFilePaths(paths)),
  });

  // Send client-local paths (a Finder drop or copied files) to the host and
  // insert the resulting chips. The bytes go by path, which Rust streams in
  // chunks, so nothing here is bounded by what one frame holds.
  //
  // An image small enough to read in one go takes the older route instead: that
  // read is what seeds its thumbnail from the bytes just sent. A bigger one still
  // travels, and its chip fetches a thumbnail back from the host like any other
  // host image. A refusal that carries a reason — a host too old to be sent a
  // file this size — is shown as-is; addSaving covers the rest by count.
  const addPeerLocalFiles = useCallback(
    (paths: string[]) => {
      const told = new Set<string>();
      const sendByPath = async (path: string): Promise<SavedPath> => ({ path: await uploadPeerFile(terminalId, path) });
      const save = async (path: string): Promise<SavedPath> => {
        try {
          if (!isImagePath(path)) return await sendByPath(path);
          const input = await NotesReadFileAsInput(path, PEER_UPLOAD_MAX_BYTES).catch(() => null);
          const b64 = input?.data;
          if (!b64) return await sendByPath(path);
          return await uploadPeerImage(b64, input.mimeType || "image/png", base64ByteLength(b64));
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          if (!told.has(reason)) toast.error(reason);
          told.add(reason);
          return "told";
        }
      };
      addSaving((i) => (isImagePath(paths[i]) ? "image" : "file"), paths.map((path) => () => save(path)));
    },
    [terminalId, uploadPeerImage, addSaving],
  );

  // Focus the field and seat the caret at the drop point so a dropped image
  // lands where the pointer is. Focus must precede the caret seat — WebKit
  // ignores a programmatic selection on an unfocused field.
  const focusAtPoint = useCallback((x: number, y: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    placeCaretFromPoint(editor, x, y);
  }, []);

  const claimsDrop = useCallback(
    (x: number, y: number) =>
      pointInBox(containerRef.current, x, y) ||
      (takesAnyDrop && !document.elementFromPoint(x, y)?.closest("[data-composer-box]")),
    [takesAnyDrop],
  );

  useComposerDragMove(editorRef, containerRef);

  // OS file drops (from Finder) arrive as paths via the shared drop bridge.
  useEffect(() => {
    return registerFileDropHandler(
      "terminal-composer",
      (x, y, paths) => {
        if (paths.length === 0 || !claimsDrop(x, y)) return false;
        if (pointInBox(containerRef.current, x, y)) focusAtPoint(x, y);
        else focusAtEnd();
        if (isRemotePeer) void addPeerLocalFiles(paths);
        else insertFilePaths(paths);
        setDragOver(false);
        return true;
      },
      { first: takesAnyDrop },
    );
  }, [isRemotePeer, addPeerLocalFiles, insertFilePaths, claimsDrop, focusAtPoint, focusAtEnd, takesAnyDrop]);

  // Native (Finder) drags don't raise DOM dragover in the webview, so the drop
  // overlay follows the runtime's own drag events.
  useEffect(() => {
    const off = () => setDragOver(false);
    const unwatch = watchFileDrag((x, y) => setDragOver(claimsDrop(x, y)), off);
    // Backstop the DOM-drag overlay (handleDrop/onDragLeave) against a drag that
    // ends or drops outside the composer without a matching leave event.
    window.addEventListener("dragend", off);
    window.addEventListener("drop", off);
    return () => {
      unwatch();
      window.removeEventListener("dragend", off);
      window.removeEventListener("drop", off);
    };
  }, [claimsDrop]);

  // Plain text — inserted verbatim so rich clipboard HTML can't leak markup (or
  // styled chips) into the field. A pasted "[Image #N]" token whose path is
  // still mapped (a cut/copied chip) is rebuilt as the image chip.
  const insertPastedText = useCallback(
    (text: string) => {
      const segments = splitByImageTokens(text);
      if (segments.some((s) => s.image !== null && imagePaths.current.has(s.image))) {
        insertItems(
          segments
            .map((s) => (s.image !== null && imagePaths.current.has(s.image) ? createImageChip(s.image) : s.text))
            .filter((it) => typeof it !== "string" || it.length > 0),
          false,
        );
      } else {
        const clean = text.replace(/\r\n?/g, "\n");
        rememberAsChip(pasteChip(clean));
        insertPlainText(editorRef.current!, clean, "insertFromPaste");
      }
      chipFieldMentions(editorRef.current!);
    },
    [insertItems, chipFieldMentions, rememberAsChip],
  );

  const handlePaste = useCallback(
    (e: ClipboardEvent<HTMLDivElement>) => {
      const dt = e.clipboardData;
      if (!dt) return;
      // Raw image bytes (e.g. one or more screenshots) — the common case.
      const imageBlobs = Array.from(dt.items)
        .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
        .map((it) => it.getAsFile())
        .filter((b): b is File => b !== null);
      if (imageBlobs.length > 0) {
        e.preventDefault();
        addImageBlobs(imageBlobs);
        return;
      }
      // Copied files (WebKit often omits the MIME) — resolve real paths. Any file
      // type is accepted; non-image files become named chips like dropped ones.
      if (dt.types.includes("Files") || dt.files.length > 0) {
        e.preventDefault();
        void ReadClipboardFiles()
          .then((paths) => {
            if (!Array.isArray(paths) || paths.length === 0) return;
            if (isRemotePeer) void addPeerLocalFiles(paths);
            else insertFilePaths(paths);
          })
          .catch(() => {});
        return;
      }
      // A copy made in any lpm composer this app run resolves to its token→path
      // payload via the copy registry: rebuild text + chips from it (with fresh
      // tokens), so a prompt pastes whole across composers. Checked after real
      // files so a clipboard holding both prefers the actual image bytes.
      const payload = guest ? null : readClipboardPayload(dt);
      if (payload) {
        e.preventDefault();
        insertItems(payloadToItems(payload, registerImagePath), false);
        return;
      }
      e.preventDefault();
      const text = dt.getData("text/plain");
      if (text) insertPastedText(text);
      // WebKitGTK's paste events never carry an image, so one that brought no
      // text may still have an image behind it.
      else if (isLinux) {
        void readBackendImage(ReadClipboardImage)
          .catch(() => null)
          .then((image) => {
            if (image?.kind === "image") addImageBlobs([image.blob]);
          });
      }
    },
    [addImageBlobs, addPeerLocalFiles, guest, insertFilePaths, insertItems, insertPastedText, isRemotePeer, registerImagePath],
  );

  // Ctrl+Shift+V off macOS with no paste event behind it: the clipboard is read
  // instead and fed through the same routes as handlePaste. Text needs the
  // field's focus to type into; without it the text lands like a chip insert.
  const pasteFromClipboard = useCallback(() => {
    const readImage = isLinux ? () => readBackendImage(ReadClipboardImage) : undefined;
    void readPasteContent(ReadClipboardFiles, () => ReadClipboardText(true), undefined, readImage).then((clip) => {
      const editor = editorRef.current;
      if (!clip || !editor) return;
      if (clip.kind === "files") {
        if (isRemotePeer) void addPeerLocalFiles(clip.paths);
        else insertFilePaths(clip.paths);
      } else if (clip.kind === "image") {
        addImageBlobs([clip.blob]);
      } else if (editor.contains(document.activeElement)) {
        insertPastedText(clip.text);
      } else {
        insertItems([clip.text], false);
      }
    });
  }, [addImageBlobs, addPeerLocalFiles, insertFilePaths, insertItems, insertPastedText, isRemotePeer]);

  // In-app / web drags deliver File objects through the DOM (OS file drops go
  // through the bridge handler above instead).
  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      setDragOver(false);
      const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      focusAtPoint(e.clientX, e.clientY);
      addImageBlobs(files);
    },
    [addImageBlobs, focusAtPoint],
  );

  // Retire the just-sent prompt, resolved by id because a tab switch during an
  // image upload can leave it no longer the active one. With "auto close on send"
  // on (the default) a sent prompt drops its tab when others are open — its
  // neighbour takes over — and a lone tab is cleared in place. With it off the
  // tab always stays and is only cleared, so a send never pulls a prepared input
  // out from under the user. Clearing the active prompt empties the live editor
  // (syncState mirrors it back into the tab); an inactive one clears its snapshot.
  // What was typed into it while its images uploaded was never sent, and stays.
  const finishSend = (sentId: string, editor: HTMLDivElement) => {
    const idx = tabs.current.findIndex((t) => t.id === sentId);
    const autoClose = getSettings().autoCloseComposerOnSend !== false;
    const sent = sending.current.get(sentId);
    const field = sentId === activeId.current ? serializeEditor(editor) : (tabs.current[idx]?.text ?? "");
    const rest = sent === undefined ? "" : unsentRemainder(sent, field);
    if (idx !== -1 && rest) {
      if (sentId === activeId.current) {
        leaveRecall();
        tie(tabs.current[idx]);
        applyHistoryEntry(editor, { text: rest, images: Object.fromEntries(imagePaths.current) });
      } else {
        letGoOf(tabs.current[idx]);
        tabs.current[idx].text = rest;
      }
    } else if (idx !== -1 && autoClose && tabs.current.length > 1) {
      removeTabAt(idx, sentId === activeId.current);
    } else if (idx !== -1) {
      if (sentId === activeId.current) {
        leaveRecall();
        imagePaths.current.clear();
        setEditorContent(editor, "");
        setPreview(null);
      } else {
        const tab = tabs.current[idx];
        letGoOf(tab);
        tab.text = "";
        tab.imagePaths = new Map();
        tab.imgCounter = 0;
      }
    }
    syncState();
    // A send clears the active tab; push that cleared text to the phone at once
    // rather than waiting out the debounce.
    flushRemoteDraft();
    // Only a send that cleared the active tab in place resets undo here; a tab
    // switch (autoclose, or a background send finishing while the user edits
    // another tab) is covered by the activeTabId effect and must not wipe the
    // undo history of the tab being edited now.
    if (sentId === activeId.current) edits.reset();
    expand.collapse();
    editor.focus();
  };

  // What this terminal receives for a given message. Resolved against whichever
  // terminal it is going to — this one for a live send, the picked one for a
  // prompt sent to another tab — since each image is uploaded for that pane's
  // host. Shared by live sends and history re-sends.
  const buildPayloadForHere = (text: string, images: Record<string, string>) =>
    guest
      ? Promise.resolve(splitByImageTokens(text).filter((s) => s.image === null).map((s) => s.text).join(""))
      : buildTerminalPayload(terminalId, text, images);

  // Put a just-sent prompt at the head of this terminal's recall ring. The
  // prepend shifts every existing entry up by one; nudge each recall cursor
  // (per-tab and the live one) so it stays anchored to its message.
  const rememberSent = (text: string, images: Record<string, string>) => {
    history.current.unshift({ text, images });
    walk.current = null;
    for (const t of tabs.current) if (t.histIdx >= 0) t.histIdx += 1;
    if (histIdx.current >= 0) histIdx.current += 1;
  };

  // A message gone from the composer: remembered for ↑, kept in durable
  // history, and its draft retired.
  const settleSent = (sentId: string, editor: HTMLDivElement, text: string, images: Record<string, string>, draftId?: string) => {
    rememberSent(text, images);
    recordMessage({ text, projectName, terminalId: historyKey, terminalLabel: targetLabel, images, draftId });
    finishSend(sentId, editor);
  };

  // Hand a prompt to the terminal, or to the agent a launchpad's input starts.
  // `sentId`: the prompt tab it was typed in, which notes a dictated one.
  const submitHere = async (text: string, images: Record<string, string>, sentId?: string, { stay, now }: SendHow = {}): Promise<boolean> => {
    if (launch) return launch.start(text, images);
    const payload = await buildPayloadForHere(text, images).catch(toastUploadFailed);
    if (payload === null) return false;
    const submit = () => onSubmit(payload, now);
    if (!(stay ? sendWithoutScrolling(submit) : submit())) return false;
    if (sentId !== undefined && takeDictated(sentId)) notePromptOrigin(projectName, terminalId, payload, "dictated");
    agentStop.sent({ text, images });
    return true;
  };

  // Deliver a prompt (its text + token→local-path image map) to the target
  // terminal and retire the active draft — resolve image pastes, submit, bump
  // the recall ring, record durable history, then clear the field. Shared by the
  // manual ↵ send and the run-in-duplicates "copy #1" send, which fires the same
  // prompt into this terminal while the dialog spins up the extra copies.
  // `skillFor` is the agent whose lpm skill, typed as `/name args`, is worked out first.
  const deliverPrompt = async (
    written: string,
    images: Record<string, string>,
    how?: SendHow,
    skillFor?: AICLI | null,
  ): Promise<boolean> => {
    const editor = editorRef.current;
    if (!editor) return false;
    // A model switch has the agent's picker open and drives it with raw keys; a
    // prompt pasted into that lands as picker input and its CR confirms whatever
    // row is highlighted. The draft is kept, so ↵ again once the switch settles.
    if (heldBySwitch(terminalId)) return false;
    // The editor stays editable across the upload await, so pin which prompt is
    // being sent now; a concurrent tab switch must not redirect the retire below.
    const sentId = activeId.current;
    // Re-entry guard scoped to this prompt: block a second Enter on the same tab
    // mid-upload, while a different prepared prompt can still be sent.
    if (sending.current.has(sentId)) return false;
    sending.current.set(sentId, serializeEditor(editor));
    const draftId = draftOf(sentId);
    try {
      let text: string | null = written;
      if (skillFor && lpmRun.match(written)) {
        text = await readySkill(sentId, written, skillFor);
        if (text === null || heldBySwitch(terminalId)) return false;
      }
      if (hasFreshChanges(text)) text = await readFreshChanges(text, cwd);
      if (!(await submitHere(text, images, sentId, how))) return false;
      const todoId = takeTodo(sentId);
      if (todoId) todoSentIn(todoId, projectName, terminalId, agentName);
      noteSlashSent(text);
      settleSent(sentId, editor, typedMessage(text), images, draftId);
      return true;
    } finally {
      sending.current.delete(sentId);
    }
  };

  // A command the chat answers itself is remembered for ↑ as a sent one is.
  const letGo = (text: string, images: Record<string, string>) => {
    const editor = editorRef.current;
    if (!editor) return;
    noteSlashSent(text);
    settleSent(activeId.current, editor, text, images, draftOf(activeId.current));
  };

  // An answer written for the agent's question goes into the question, and is
  // remembered for ↑ as a sent message is.
  const deliverAnswer = async (text: string, images: Record<string, string>, approve: boolean): Promise<boolean> => {
    const editor = editorRef.current;
    const sentId = activeId.current;
    if (!editor || sending.current.has(sentId)) return false;
    sending.current.set(sentId, serializeEditor(editor));
    const draftId = draftOf(sentId);
    try {
      if (hasFreshChanges(text)) text = await readFreshChanges(text, cwd);
      if (!(await askAnswer.send(text, images, approve))) return false;
      if (text.trim()) settleSent(sentId, editor, text, images, draftId);
      else finishSend(sentId, editor);
      return true;
    } finally {
      sending.current.delete(sentId);
    }
  };

  useBoxedAnswer(terminalId, async () => {
    const editor = editorRef.current;
    const value = editor ? serializeEditor(editor) : "";
    if (!value.trim() && !askAnswer.clears) return true;
    return deliverAnswer(value, Object.fromEntries(imagePaths.current), false);
  });

  const approveAnswer = () => {
    const editor = editorRef.current;
    const value = editor ? serializeEditor(editor) : "";
    if (value.trim()) void deliverAnswer(value, Object.fromEntries(imagePaths.current), true);
  };

  const sendWith = (picked: AgentDialogOption) => {
    const editor = editorRef.current;
    const value = editor ? serializeEditor(editor) : "";
    if (value.trim() && askChoice.answer(picked)) void deliverAnswer(value, Object.fromEntries(imagePaths.current), false);
  };

  // Sending, queuing or filing a prompt whose "@" pick is still loading, or whose
  // picture is still being saved, waits for it: until then the prompt says "@…"
  // and not what was picked, or goes without its picture.
  const withPicks = (go: () => void) => {
    const prompt = activeId.current;
    const settled = (landed: boolean) => {
      setHeldPrompts((held) => held.filter((id) => id !== prompt));
      if (landed && activeId.current === prompt) withPicks(go);
    };
    if (pickLoads.holds(prompt, settled) || holdForSaving(prompt, settled)) {
      setHeldPrompts((held) => (held.includes(prompt) ? held : [...held, prompt]));
    } else go();
  };

  const askAboutGone = useGonePictures({
    editorRef,
    promptId: () => activeId.current,
    remove: (chips) => {
      commitUndo();
      chips.forEach(dropImageChip);
      syncState();
      commitUndo();
    },
  });
  const withPrompt = (go: () => void) => withPicks(() => askAboutGone(go));

  const send = async (how?: SendHow) => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    if (scheduledEdit) return scheduledEdit.save();
    const value = serializeEditor(editor);
    if (!value.trim()) {
      if (askAnswer.clears) return void deliverAnswer("", {}, false);
      const recap = videoIdle && videoSubjects.find((s) => s.id === DEFAULT_VIDEO_SUBJECT);
      if (recap) await sendVideoSubject(recap);
      else launch?.start("", {});
      return;
    }
    // Snapshot the token→local-path map now (before it's cleared) — a plain-object
    // copy, so a concurrent send clearing the live map can't strip paths mid-upload.
    const images = Object.fromEntries(imagePaths.current);
    if (askAnswer.target) return void deliverAnswer(value, images, false);
    // A message sent while the agent's question waits answers it in its box,
    // as a pasted prompt would only pick the highlighted answer.
    const onScreen = readAgentDialog(terminalId);
    const box = answerBox(onScreen);
    if (!forwardTo && onScreen && box && answerInComposer(terminalId, onScreen, box)) {
      return void deliverAnswer(value, images, false);
    }
    const local = runChatCommand(terminalId, value);
    if (local === "done") return letGo(value, images);
    if (local) return;
    // A yes or a no takes it as its note: the line over the box asks which. A
    // command is no note.
    if (!forwardTo && !answer.kind && !/^\s*[/!]/.test(value) && askChoice.offer(onScreen)) return;
    // The mode covers one prompt: it ends once that prompt has gone out, and
    // stays for another try when it couldn't.
    if (forwardTo || answer.kind) {
      if ((await deliverPrompt(wrapPrompt(value), images, how)) && !forwardTo) answer.sent(value);
      return;
    }
    await deliverPrompt(value, images, how, slashCli);
  };

  useDictatedSend(editorRef, () => withPrompt(() => void send()));

  const sendVideoSubject = async (subject: VideoSubject) => {
    if (await deliverPrompt(answer.wrap(subject.prompt), {})) answer.sent(subject.prompt);
  };

  // `/name args` for one of the user's lpm skills: the agent runs it as a skill
  // when it can, else it gets the prompt with the arguments filled in. One still
  // unfilled puts the prompt in the input instead, to finish by hand, ahead of
  // what was typed there since. `id`: the prompt being sent.
  const readySkill = (id: string, text: string, cli?: AICLI) =>
    lpmRun.ready(text, cli, (prompt) => {
      const editor = editorRef.current;
      switchTab(id);
      if (!editor || activeId.current !== id) return;
      const since = unsentRemainder(sending.current.get(id) ?? text, serializeEditor(editor));
      loadFromHistory(since ? `${prompt} ${since}` : prompt, Object.fromEntries(imagePaths.current), activeTab());
      sendLater.close();
      elsewhere.close();
    });

  // A prompt kept for later, as Send would have it go now.
  const readyForLater = async ({ id, text }: ComposerPrompt) =>
    slashCli && !forwardTo && !answer.kind ? readySkill(id, text, slashCli) : text;

  // Fire a message chosen from the history popover straight at the terminal,
  // without loading it into the composer first. It goes where a live send would,
  // to the chat for a command it answers itself or to the agent open through
  // Claude; a delivered message is recorded so it bumps to the top of history,
  // then focus moves to the terminal to watch the result, unless the chat hides it.
  const sendFromHistory = async (text: string, images: Record<string, string>, ties?: PromptTies) => {
    if (!text.trim()) return;
    const local = runChatCommand(terminalId, text);
    if (local === "kept") return;
    if (!local) {
      if (heldBySwitch(terminalId)) return;
      if (hasFreshChanges(text)) text = await readFreshChanges(text, cwd);
      if (!(await submitHere(forwardTo ? forwardedTo(forwardTo, text) : text, images))) return;
    }
    noteSlashSent(text);
    recordMessage({ text, projectName, terminalId: historyKey, terminalLabel: targetLabel, images, draftId: ties?.draftId });
    if (inChat) editorRef.current?.focus();
    else onFocusTerminal();
  };

  // File the current prompt away without sending it (`keep` stores it and says
  // what to announce once it's filed), then clear the composer the same way a
  // send does (auto-close the tab, or clear it in place) so the field is ready
  // for the next prompt.
  const parkPrompt = async (
    keep: (text: string, images: Record<string, string>) => Promise<() => void>,
    failed: (e: unknown) => string,
  ) => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    const value = serializeEditor(editor);
    if (!value.trim()) return;
    // Same re-entry guard send() uses: the field stays editable across the write,
    // so a save must not race a send (or a second save) of the same prompt.
    const draftId = activeId.current;
    if (sending.current.has(draftId)) return;
    const images = Object.fromEntries(imagePaths.current);
    sending.current.set(draftId, value);
    try {
      // Only clear the field once the prompt is safely kept, so a failed write
      // never discards it.
      const announce = await keep(value, images);
      finishSend(draftId, editor);
      announce();
    } catch (e) {
      toast.error(failed(e));
    } finally {
      sending.current.delete(draftId);
    }
  };

  // A draft in message history, reopened later from the history popover.
  const saveCurrentDraft = async () =>
    scheduledEdit ? scheduledEdit.save() : parkPrompt(
      (text, images) => fileDraft({ projectName, historyKey, terminalLabel: targetLabel, text, images, draftId: draftOf(activeId.current) }),
      () => DRAFT_FAILED,
    );

  // A to-do for this project, to hand an agent later. A prompt that is one
  // already goes back to the list as it reads now.
  const saveAsTodo = () => {
    const held = activeTab()?.todoId;
    return parkPrompt(async (value, images) => {
      const text = promptWithImagePaths(await readFreshChanges(value, cwd), images);
      const kept = todoStillWaits(held);
      const todo = kept ? await updateTodo(held, { text }) : await keepAsTodo(projectName, text);
      return () => todoKeptToast(todo, kept ? "To-do updated" : `Saved to ${todoList}`);
    }, (e) => `${TODO_NOT_SAVED}: ${errorText(e)}`);
  };

  // Present chips only: a path whose chip was deleted is no longer part of the
  // prompt, and must not be carried along.
  const presentImages = useCallback((editor: HTMLElement) => {
    const present = presentImageTokens(editor);
    return [...imagePaths.current].filter(([token]) => present.has(token));
  }, []);

  // The prompt in the input as Send later schedules it.
  const readPrompt = useCallback((): ComposerPrompt | null => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return null;
    const text = serializeEditor(editor);
    if (!text.trim()) return null;
    const images = Object.fromEntries(presentImages(editor));
    const { todoId, edited, draftId } = activeTab() ?? {};
    return {
      id: activeId.current,
      text: wrapPrompt(text),
      images,
      todoId: todoStillWaits(todoId) ? todoId : undefined,
      edited,
      draftId,
    };
  }, [activeTab, presentImages, wrapPrompt]);

  // Bring a prompt back into the input: in place when the input is empty, as its
  // own prepared prompt when something is already being typed, so nothing there
  // is overwritten.
  const restorePrompt = (text: string, images: Record<string, string>, ties?: PromptTies) => {
    const editor = editorRef.current;
    const open = ties?.editing ? tabs.current.find((t) => t.editing === ties.editing) : undefined;
    if (editor && open) {
      switchTab(open.id);
      editor.focus();
      return;
    }
    // While an action rewrites the input, the prompt arrives as its own
    // prepared prompt instead, which never displaces the one being rewritten.
    if (!editor || rewriting()) {
      deliverPromptDraft(terminalId, historyKey, text, images, ties);
      return;
    }
    if (!serializeEditor(editor).trim()) {
      loadFromHistory(text, images, ties);
      return;
    }
    syncState();
    const tab = tabFromPrompt(text, images, ties);
    tabs.current.push(tab);
    loadTab(tab);
    refreshTabView();
    syncState();
    editor.focus();
  };

  const sendLater = useComposerSendLater({
    projectName,
    terminalId,
    historyKey,
    targetLabel,
    agent: agentName,
    edited: editedHere,
    readPrompt,
    ready: readyForLater,
    claim: (id) => {
      if (sending.current.has(id) || !editorRef.current) return false;
      sending.current.set(id, serializeEditor(editorRef.current));
      return true;
    },
    release: (id) => sending.current.delete(id),
    retire: (id) => {
      const editor = editorRef.current;
      // Its to-do waits on the schedule with it now.
      takeTodo(id);
      if (editor) finishSend(id, editor);
      answer.turnOff();
    },
    restore: restorePrompt,
    shown,
  });

  const scheduledEdit = useScheduledEdit({
    terminalId,
    editing: editingHere,
    read: readPrompt,
    ready: readyForLater,
    claim: (id) => {
      if (sending.current.has(id) || !editorRef.current) return false;
      sending.current.set(id, serializeEditor(editorRef.current));
      return true;
    },
    release: (id) => sending.current.delete(id),
    leave: () => {
      const editor = editorRef.current;
      const tab = tabs.current.find((t) => t.editing === editingHere);
      if (!tab || !editor) return;
      tab.editing = undefined;
      finishSend(tab.id, editor);
    },
  });

  // A picker left open while this input goes off screen (another project, a
  // service tab) would schedule for a terminal no longer in view.
  useEffect(() => {
    if (!shown) sendLater.close();
  }, [shown, sendLater.close]);

  // Hand the current prompt to the duplicate flow. The current project is copy
  // #1: serialize the field and its live attachments (present tokens only), tag
  // it with the terminal's launch command / originating action, and let the host
  // open the seeded Duplicate dialog for the remaining `count - 1` copies. On
  // confirm the host fires `runHere`, which runs the prompt as the dialog has it
  // in THIS terminal — so the current project and every copy run it in parallel. Nothing
  // runs until confirm.
  const runInDuplicates = async (count: number) => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    const written = serializeEditor(editor);
    if (!written.trim()) return;
    const images = presentImages(editor).map(([token, path]): ComposerImage => ({ token, path }));
    const text = await readFreshChanges(written, cwd);
    const runHere: RunPromptHere = async (prompt) => {
      if (rewriting() || !prompt.text.trim()) return;
      const map: Record<string, string> = {};
      for (const img of prompt.images) map[img.token] = img.path;
      await deliverPrompt(prompt.text, map);
    };
    onRunInDuplicates?.(
      {
        prompt: { text, images, pending: false },
        count: count - 1,
        command: launchCmd,
        actionName,
        agent: detectAICLI(agent) ?? slashCli ?? undefined,
        currentPick: modelPick,
      },
      runHere,
    );
  };

  // "Send to another tab" and "Send in a fork". `target` is null while the tab
  // picker is closed; it opens on the prompt, shown at its top, whose image count
  // decides whether a tab on another Mac can take it at all. `busy` holds it open
  // but inert while a send is in flight — a target's image upload is a round-trip
  // that can still fail.
  const elsewhere = useSendElsewhere({
    projectName,
    terminalId,
    cli: slashCli,
    cwd,
    hold: () => {
      const editor = editorRef.current;
      const id = activeId.current;
      if (!editor || rewriting() || sending.current.has(id)) return null;
      const text = serializeEditor(editor);
      if (!text.trim()) return null;
      const images = Object.fromEntries(presentImages(editor));
      sending.current.set(id, text);
      const todoId = tabs.current.find((t) => t.id === id)?.todoId;
      return { id, text, images, draftId: draftOf(id), todoId: todoStillWaits(todoId) ? todoId : undefined };
    },
    letGo: (id) => sending.current.delete(id),
    ready: ({ id, text }, cli) => readySkill(id, text, cli),
    retire: ({ id }, to) => {
      const gone = takeTodo(id);
      if (gone && to) todoWentTo(gone, to.row, to.mode);
      if (editorRef.current) finishSend(id, editorRef.current);
    },
    remember: rememberSent,
    fork: onFork,
  });

  // Rebuild the field from a recalled/saved message: a chip for each token with
  // a mapped path, plain text otherwise (a literally-typed "[Image #N]" with no
  // path stays text rather than becoming a phantom, path-less chip). Leaves
  // histIdx to the caller; advances imgCounter past any recalled index so a
  // later paste can't collide.
  const applyHistoryEntry = (editor: HTMLDivElement, entry: ComposerHistoryEntry) => {
    editor.replaceChildren();
    imagePaths.current = new Map();
    let maxIdx = imgCounter.current;
    for (const seg of splitByImageTokens(entry.text)) {
      const path = seg.image === null ? undefined : entry.images[seg.image];
      if (seg.image !== null && (path || savingKind(activeId.current, seg.image))) {
        if (path) imagePaths.current.set(seg.image, path);
        editor.appendChild(createImageChip(seg.image));
        maxIdx = Math.max(maxIdx, seg.image);
      } else if (seg.text) {
        editor.appendChild(document.createTextNode(seg.text));
      }
    }
    imgCounter.current = maxIdx;
    chipFieldMentions(editor);
    syncState();
    placeCaretAtEnd(editor);
  };

  // Another prompt in the field's place: what recall stepped off is let go first,
  // or the draft it parked would be kept as this tab's rather than the new words.
  const replacePrompt = (editor: HTMLDivElement, entry: ComposerHistoryEntry, ties: PromptTies = {}) => {
    leaveRecall(ties);
    const tab = activeTab();
    if (tab) tie(tab, ties);
    applyHistoryEntry(editor, entry);
  };

  const undoSnapshot = (): UndoSnapshot | null => {
    const editor = editorRef.current;
    if (!editor) return null;
    // Only the attachments in the field: a path registered for a chip that is
    // about to be inserted must not make the pre-insert state look different
    // once it is restored, or redo would treat it as a fresh edit and drop the
    // redo history.
    // One pasted here is left out too, saved or not yet: its path is looked up
    // when the step comes back, so being saved in between isn't a step of its own.
    // A recalled prompt keeps its numbers, so its picture can share one with a
    // picture pasted here: the step holds that path itself.
    const present = presentImageTokens(editor);
    return {
      text: serializeEditor(editor),
      images: Object.fromEntries(
        [...imagePaths.current].filter(
          ([token, path]) => present.has(token) && path !== landedPath(activeId.current, token),
        ),
      ),
      caret: caretOffsetInSerialized(editor),
      ...tiesOf(activeTab() ?? {}),
    };
  };

  const applyUndoSnapshot = (snap: UndoSnapshot) => {
    const editor = editorRef.current;
    if (!editor) return;
    const images = { ...snap.images };
    for (const { image } of splitByImageTokens(snap.text)) {
      if (image === null || images[image]) continue;
      const path = landedPath(activeId.current, image);
      if (path) images[image] = path;
    }
    replacePrompt(editor, { ...snap, images }, { ...snap, todoId: todoFreeFor(snap.todoId, terminalId) ? snap.todoId : undefined });
    if (snap.caret !== null) placeCaretAtSerializedOffset(editor, snap.caret);
    highlightCommand(editor, isSlashCommand, memorySessionIds);
    setSlashOpen(false);
    setMentionOpen(false);
    setHint(null);
  };

  const edits = useComposerUndo({
    editorRef,
    read: undoSnapshot,
    apply: applyUndoSnapshot,
    locked: rewriting,
  });
  const commitUndo = edits.commit;

  // The card a mention chip opens on click, anchored where the chip sat.
  const [chipCard, setChipCard] = useState<{ chip: HTMLElement; rect: DOMRect } | null>(null);
  const openChipCard = (chip: HTMLElement) => setChipCard({ chip, rect: chip.getBoundingClientRect() });
  const cardMention = chipCard && mentionOf(chipCard.chip);
  // Each change from the card is its own undo step.
  const replaceChipNode = (chip: HTMLElement, next: Node) => {
    const editor = editorRef.current;
    if (!editor || !chip.isConnected) return false;
    commitUndo();
    chip.replaceWith(next);
    anchorEditor(editor);
    leaveRecall();
    syncState();
    commitUndo();
    return true;
  };
  const replaceChip = (chip: HTMLElement, next: Captured) => {
    rememberAsChip(next);
    const node = createMentionChip(next.text, next.spec);
    if (replaceChipNode(chip, node)) openChipCard(node);
  };
  const showChipAsText = (chip: HTMLElement, { text, spec }: Captured) => {
    rememberAsChip({ text, spec: { ...spec, asText: true } });
    replaceChipNode(chip, document.createTextNode(text));
    setChipCard(null);
    editorRef.current?.focus();
  };

  // Off macOS a Ctrl+B/I/U formatting input is never wanted in a plain prompt.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || isMac) return;
    const onBeforeInput = (e: InputEvent) => {
      if (isFormatInput(e.inputType)) e.preventDefault();
    };
    editor.addEventListener("beforeinput", onBeforeInput);
    return () => editor.removeEventListener("beforeinput", onBeforeInput);
  }, []);

  // Reset on tab switch (and the mount that seeds the first tab).
  useEffect(() => {
    edits.reset();
  }, [activeTabId, edits]);

  // Arrow Up/Down through the sent-message ring. The cursor is advanced before
  // the field is rewritten so applyHistoryEntry's syncState parks the new
  // position (and stash) with the draft it belongs to. The rewrite is bracketed
  // in two undo steps (like applyRewrite) so ⌘Z restores whatever the recall
  // replaced — an accidental ArrowUp must not lose the typed draft.
  const recall = (delta: 1 | -1): boolean => {
    const editor = editorRef.current;
    if (!editor) return false;
    if (histIdx.current === -1 || !walk.current) walk.current = recallRing(history.current, projectRecall());
    const tab = activeTab();
    const step = stepRecall({ index: histIdx.current, stash: histStash.current }, delta, walk.current, {
      text: serializeEditor(editor),
      images: Object.fromEntries(imagePaths.current),
      ...tiesOf(tab ?? {}),
    });
    if (!step) return false;
    commitUndo();
    histIdx.current = step.index;
    histStash.current = step.stash;
    if (tab) Object.assign(tab, tiesOf(step.entry));
    applyHistoryEntry(editor, step.entry);
    highlightCommand(editor, isSlashCommand, memorySessionIds);
    commitUndo();
    return true;
  };

  // Load a message chosen from the history popover, replacing the current draft.
  // Bracketed in undo steps so ⌘Z brings the replaced draft back.
  const loadFromHistory = (text: string, images: Record<string, string>, ties?: PromptTies) => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    commitUndo();
    replacePrompt(editor, { text, images }, ties);
    commitUndo();
    editor.focus();
  };

  // Re-evaluate the slash menu after every edit. It opens whenever the target
  // terminal runs a known CLI and the caret sits in a "/<frag>" run — at the
  // start of the prompt or, except for Codex, anywhere later in it — and closes
  // the moment that run ends (an argument, a space) or matches no command.
  const updateSlashMenu = () => {
    const editor = editorRef.current;
    if (!editor || rewriting() || !slashCli) {
      setSlashOpen(false);
      return;
    }
    const before = textBeforeCaret(editor);
    const frag = before !== null ? slashFragmentAt(slashCli, before) : null;
    if (frag === null) {
      setSlashOpen(false);
      return;
    }
    if (frag === "") void refreshSlash();
    const items = filterSlash(frag);
    slashShown.current = frag;
    if (items.length === 0) {
      setSlashOpen(false);
      return;
    }
    // Anchor to the caret; a collapsed caret at line start can report a zero-size
    // rect in WebKit, so fall back to the editor box then.
    let rect = editor.getBoundingClientRect();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const caret = sel.getRangeAt(0).getBoundingClientRect();
      if (caret.height > 0) rect = caret;
    }
    setSlashItems(items);
    setSlashIndex(0);
    setSlashRect(rect);
    setSlashOpen(true);
  };

  // A command added since the list was last read joins the open menu.
  useEffect(() => {
    if (!slashOpen) return;
    const next = refreshedCommands(filterSlash(slashShown.current), slashItems[slashIndex]);
    if (next.items.length === 0) return;
    setSlashItems(next.items);
    setSlashIndex(next.index);
    // Only the list behind an open menu; typing goes through updateSlashMenu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSlash]);

  const mentionRows = (mode: typeof mentionMode, frag: string) =>
    mode === "cmdArg" ? rankMentions(memorySessions, frag) : filterMentions(frag);

  // Re-evaluate the "@" mention menu after every edit. It opens whenever the caret
  // sits in an "@<frag>" run (after whitespace, no spaces) in any terminal's
  // composer, and closes the moment that run ends or matches nothing.
  const updateMentionMenu = () => {
    const editor = editorRef.current;
    if (!editor || rewriting()) {
      setMentionOpen(false);
      return;
    }
    const line = lineBeforeCaret(editor);
    // A "/" run at the caret belongs to the slash menu. The two triggers only
    // overlap when a chip sits between an unfinished "@" run and the "/" (both
    // accept a chip as a boundary); yielding here keeps at most one menu open.
    if (line !== null && slashCli && SLASH_TRIGGER.test(line)) {
      setMentionOpen(false);
      return;
    }
    const argMatch = line !== null && !guest ? MEMORY_ARG_TRIGGER.exec(line) : null;
    const match =
      !argMatch && line !== null && !guest && !shellAtPrompt ? MENTION_TRIGGER.exec(line) : null;
    if (!argMatch && !match) {
      setMentionOpen(false);
      return;
    }
    const mode = argMatch ? "cmdArg" : "at";
    const frag = (argMatch ?? match)![1];
    if (mode === "at") readMentionsFor(frag);
    const items = mentionRows(mode, frag);
    mentionShown.current = { frag, group: null };
    mentionAwaited.current = items.length === 0 && mode === "at" && frag.includes("/");
    if (items.length === 0) {
      setMentionOpen(false);
      return;
    }
    setMentionMode(mode);
    // Anchor to the caret, falling back to the editor box on a zero-size rect.
    let rect = editor.getBoundingClientRect();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const caret = sel.getRangeAt(0).getBoundingClientRect();
      if (caret.height > 0) rect = caret;
    }
    setMentionItems(items);
    setMentionIndex(0);
    setMentionRect(rect);
    setMentionOpen(true);
  };

  useEffect(() => {
    if (!mentionOpen) {
      if (mentionAwaited.current && document.activeElement === editorRef.current) updateMentionMenu();
      return;
    }
    const { frag, group } = mentionShown.current;
    const next = refreshedMentions(mentionRows(mentionMode, frag), group, mentionItems[mentionIndex]);
    if (next.items.length === 0) return;
    setMentionItems(next.items);
    setMentionIndex(next.index);
    // Only the lists behind an open menu; typing goes through updateMentionMenu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterMentions, memorySessions]);

  // Show the active command's argument-hint as ghost text once the line is a
  // completed "/command " with the caret at the very end (no args typed yet),
  // anchored just past the caret like the CLIs' own inline hint.
  const updateHint = () => {
    const editor = editorRef.current;
    const box = containerRef.current;
    if (!editor || !box || !slashCli) {
      setHint(null);
      return;
    }
    const before = textBeforeCaret(editor);
    const name = before !== null ? hintCommandAt(slashCli, before) : null;
    const text = name ? argumentHintFor(name) : "";
    const sel = window.getSelection();
    if (!text || !caretEdges(editor).atEnd || !sel || sel.rangeCount === 0) {
      setHint(null);
      return;
    }
    const caret = sel.getRangeAt(0).getBoundingClientRect();
    const rect = box.getBoundingClientRect();
    setHint({
      text,
      left: caret.left - rect.left,
      top: caret.top - rect.top,
      height: caret.height || inputFontSize * 1.5,
    });
  };

  // Swap the typed "/<frag>" for the chosen "/<command> " and keep editing so the
  // user can add arguments before sending. An lpm skill alone in the message goes
  // in the same way; anywhere else, or on ⇥, it takes its own path.
  const insertSlashCommand = (cmd: SlashCommand, mode: "insert" | "edit" = "insert") => {
    const editor = editorRef.current;
    setSlashOpen(false);
    if (!editor) return;
    if (cmd.source === "lpm" && (mode === "edit" || !WHOLE_SLASH.test(serializeEditor(editor)))) {
      void placeLpmCommand(editor, cmd, mode);
      return;
    }
    if (replaceSlashFragment(editor, cmd.name)) afterSlashEdit(editor);
  };

  // ⇥ puts an lpm skill's prompt in place to edit. Mid-message, what the agent
  // reads there goes in: its own call for the skill when it can run it, else the
  // prompt.
  const placeLpmCommand = async (editor: HTMLElement, cmd: SlashCommand, mode: "insert" | "edit") => {
    const editing = mode === "edit";
    const expanded = await lpmRun.expand(cmd.name, "", editing ? undefined : (slashCli ?? undefined));
    if (!expanded) return;
    if (replaceSlashFragmentWith(editor, editing ? expanded.text : `${expanded.text} `)) afterSlashEdit(editor);
  };

  const afterSlashEdit = (editor: HTMLElement) => {
    leaveRecall();
    normalizeComposer(editor);
    syncState();
    highlightCommand(editor, isSlashCommand, memorySessionIds);
    editor.focus();
    updateHint();
    updateMentionMenu();
  };

  const manageCommands = () => {
    setSlashOpen(false);
    useCommandsOpen.getState().request(projectName);
  };

  const saveAsCommand = () => {
    const editor = editorRef.current;
    const text = editor ? serializeEditor(editor).trim() : "";
    if (text) useCommandsOpen.getState().request(projectName, text);
  };

  // Swap the typed "@<frag>" for the chosen "@<insert> " and keep editing so the
  // user can continue the prompt right after the reference. A service-log is
  // resolved by lpm (the agent can't read the in-memory pane buffer) — capture
  // and inject its output inline instead of a literal token.
  const insertMention = (item: MentionItem) => {
    const editor = editorRef.current;
    if (!editor) {
      setMentionOpen(false);
      return;
    }
    // A group row drills into its children in place — the menu stays open and
    // anchored; picking a child (or typing) leaves the list.
    if (item.children) {
      mentionShown.current.group = item;
      setMentionItems(item.children);
      setMentionIndex(0);
      return;
    }
    setMentionOpen(false);
    if (mentionMode === "cmdArg") {
      const line = lineBeforeCaret(editor);
      const m = line !== null ? MEMORY_ARG_TRIGGER.exec(line) : null;
      if (m && replaceArgFragment(editor, m[1], item.insert)) {
        afterMentionEdit(editor);
        editor.focus();
      }
      return;
    }
    if (item.kind === "memory" || item.kind === "memory-save") {
      if (replaceMentionFragmentWith(editor, memoryInvocation(slashCli, item.insert))) {
        afterMemoryInsert(editor);
      }
      return;
    }
    if (item.kind === "service-log") {
      loadPick(editor, (spot) => insertServiceLog(editor, item, spot));
      return;
    }
    if (item.kind === "terminal-log") {
      const source = item.terminalId ?? terminalId;
      injectLog(editor, item.label, terminalPick(item.label, source));
      return;
    }
    if (item.kind === "diff" || item.kind === "branch-diff" || item.kind === "commit" || item.kind === "pr" || item.kind === "issue") {
      loadPick(editor, (spot) => insertGitMention(editor, item, spot));
      return;
    }
    if (item.kind === "note") {
      injectCaptured(editor, noteBlock(item));
      return;
    }
    const reference = referenceChip(item, slashCli);
    rememberAsChip(reference);
    if (item.kind === "computer" || item.kind === "agent") {
      injectCaptured(editor, `${item.insert} `);
      return;
    }
    const insert = item.lines && reference ? reference.text.slice(1) : mentionPath(item.insert, slashCli);
    const project = projectChipLookup().get(`@${insert}`);
    if (project && (item.kind === "project" || item.kind === "duplicate")) {
      rememberAsChip({ text: `@${insert}`, spec: project });
    }
    if (replaceMentionFragment(editor, insert)) {
      afterMentionEdit(editor);
      editor.focus();
    }
  };

  // Shared tail after a mention rewrites the field: reset history navigation,
  // fold stray nodes, and resync the send/preview state.
  const afterMentionEdit = (editor: HTMLDivElement) => {
    leaveRecall();
    normalizeComposer(editor);
    chipFieldMentions(editor);
    syncState();
  };

  // Shared tail after a memory invocation lands in the field. The insertion's own
  // input event has already re-opened the slash menu and hint on the bare command
  // by the time we get here; the pick is already decided, so close them and park
  // the command in the editor for the user to review and send.
  const afterMemoryInsert = (editor: HTMLDivElement) => {
    afterMentionEdit(editor);
    highlightCommand(editor, isSlashCommand, memorySessionIds);
    setSlashOpen(false);
    setMentionOpen(false);
    setHint(null);
    editor.focus();
  };

  // Footer memory button: the same invocation as an "@" pick, dropped at the
  // caret since no typed fragment precedes it.
  const insertMemorySession = (item: MentionItem) => {
    const editor = editorRef.current;
    if (editor && insertSpacedAtCaret(editor, memoryInvocation(slashCli, item.insert))) {
      afterMemoryInsert(editor);
    }
  };

  const deleteMemorySession = async (item: MentionItem) => {
    try {
      await DeleteMemorySession(projectName, item.insert);
      reloadMemorySessions();
    } catch (err) {
      toast.error(`Couldn't delete memory: ${String(err)}`);
    }
  };

  // The dialog took focus off the editor to be typed into, so hand it back —
  // the user was mid-draft when they reached for the memory list.
  const renameMemorySession = async (item: MentionItem, name: string) => {
    try {
      await RenameMemorySession(projectName, item.insert, name);
      reloadMemorySessions();
    } catch (err) {
      toast.error(`Couldn't rename memory: ${String(err)}`);
    }
    editorRef.current?.focus();
  };

  // Capture the service's current pane output (an async grab) and inject it.
  const insertServiceLog = async (
    editor: HTMLDivElement,
    item: MentionItem,
    spot: ReturnType<typeof pickedSpot>,
  ): Promise<boolean> => {
    const body = await serviceLogBody(projectName, item.paneIndex ?? 0, MENTION_LOG_LINES).catch(() => "");
    if (!editor.isConnected) return false;
    return injectLog(
      editor,
      item.label,
      body ? serviceChip(item.label, body, { paneIndex: item.paneIndex, lines: MENTION_LOG_LINES }) : null,
      spot,
    );
  };

  // Read the diff, commit, review thread or issue and drop it where
  // the "@<frag>" was; on failure the fragment goes and a toast says why.
  const insertGitMention = async (
    editor: HTMLDivElement,
    item: MentionItem,
    spot: ReturnType<typeof pickedSpot>,
  ): Promise<boolean> => {
    let read: Awaited<ReturnType<typeof captureGit>> = { text: "", chip: null };
    try {
      read = await captureGit(item, cwd);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
    if (!editor.isConnected) return false;
    rememberAsChip(read.chip);
    return injectCaptured(editor, read.text, spot);
  };

  // Drop captured output into the draft where the "@<frag>" was, as a labeled
  // fenced block — point-in-time, whatever the source shows now, not a live tail.
  // On an empty capture the typed "@<frag>" is removed and a toast explains why,
  // so nothing dangles. Shared by the service- and terminal-log mentions.
  const injectLog = (editor: HTMLDivElement, label: string, chip: Captured | null, spot = pickedSpot(editor)) => {
    if (chip) rememberAsChip(chip);
    else toast.error(`No logs for ${label}`);
    return injectCaptured(editor, chip?.text ?? "", spot);
  };

  // The picked "@<frag>" and the prompt it is in, which may not be the one in
  // the field by the time what it stands for has loaded.
  const pickedSpot = (editor: HTMLDivElement) => ({ prompt: activeId.current, at: markPickedSpot(editor) });

  const loadPick = (editor: HTMLDivElement, load: (spot: ReturnType<typeof pickedSpot>) => Promise<boolean>) => {
    const spot = pickedSpot(editor);
    const { prompt, at } = spot;
    pickLoads.add(prompt, load(spot), () => at !== null && hasPickedSpot(editor, at));
  };

  // Whether the text went in.
  const injectCaptured = (editor: HTMLDivElement, text: string, { prompt, at } = pickedSpot(editor)): boolean => {
    const filled = prompt === activeId.current && at !== null && fillPickedSpot(editor, at, text);
    if (filled) afterMentionEdit(editor);
    editor.focus();
    return filled && text !== "";
  };

  // Rebuild the field from a rewrite, bracketing it in two undo steps so ⌘Z
  // reverts to the pre-action text. Reused by the single-result path and the
  // variant picker.
  const applyRewrite = (editor: HTMLDivElement, text: string, images: Record<string, string>) => {
    commitUndo(); // finalize the pre-action text as its own undo step…
    leaveRecall();
    applyHistoryEntry(editor, { text, images });
    commitUndo(); // …and the rewrite as the next, so ⌘Z reverts it
  };

  // Release the field and put the rewrite, if there is one, into the prompt it
  // was made from. The lock pins that prompt in the field while the composer is
  // here; one that arrived while it was away may have taken its place, and the
  // rewrite then goes to the parked prompt. Ending takes the rewrite off the
  // store, so an answer lands only once.
  const finishRewrite = (answer?: string) => {
    const ended = endComposerRewrite(historyKey);
    const part = ended?.part;
    const text = part && answer !== undefined ? withPart(part, answer) : answer;
    const editor = editorRef.current;
    requestAnimationFrame(() => {
      focusAtEnd();
      if (part && editor) placeCaretAtSerializedOffset(editor, part.before.length + (answer ?? part.text).length);
    });
    if (!ended || text === undefined || !editor) return;
    if (activeId.current === ended.promptId) {
      applyRewrite(editor, text, ended.images);
      return;
    }
    const tab = tabs.current.find((t) => t.id === ended.promptId);
    if (!tab) return;
    const rewritten = tabFromPrompt(text, ended.images);
    letGoOf(tab, tab);
    tab.text = rewritten.text;
    tab.imagePaths = rewritten.imagePaths;
    tab.imgCounter = Math.max(tab.imgCounter, rewritten.imgCounter);
    syncState();
  };

  // Apply a composer action: send the current text through the user's AI CLI
  // with the action's instruction. A count above 1 asks for several rewrites
  // and opens the variant picker instead of applying one straight away. The
  // field is locked and tab switching is blocked until the answer has landed
  // (see `rewriting`), so the text and image map snapshotted here stay
  // faithful to exactly what was sent.
  const runAction = (action: ComposerAction, count = 1) => {
    const picked = refineSelection.part();
    withPicks(() => rewriteWith(action, count, picked));
  };
  const rewriteWith = (action: ComposerAction, count: number, picked: PromptPart | null) => {
    const editor = editorRef.current;
    if (!editor || rewriting()) return;
    const whole = serializeEditor(editor);
    const part = (picked && findPart(whole, picked)) ?? undefined;
    const value = part?.text ?? whole;
    if (!value.trim()) return;
    startComposerRewrite(historyKey, {
      projectName,
      cwd,
      ai,
      action,
      value,
      count,
      part,
      terminalId,
      promptId: activeId.current,
      images: Object.fromEntries(imagePaths.current),
    });
  };

  // The answer lands here whether the composer sat through the wait or was
  // swapped out and came back to it: the field is rebuilt through the
  // history-entry path, so any preserved image tokens become chips. Several
  // rewrites wait for the picker instead, which keeps the field locked until
  // one is chosen.
  const outcome = rewrite?.outcome ?? null;
  const variantList = outcome?.kind === "variants" ? outcome.list : null;
  useEffect(() => {
    if (!outcome || outcome.kind === "variants") return;
    finishRewrite(outcome.kind === "text" ? outcome.text : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per answer
  }, [outcome]);

  // Bracketed in undo steps — chip removal fires no input event, so without an
  // explicit step ⌘Z couldn't bring the deleted image back.
  const dropImageChip = (chip: HTMLElement) => {
    imagePaths.current.delete(Number(chip.dataset.img));
    removeChip(chip);
  };
  const deleteImageChip = (chip: HTMLElement) => {
    commitUndo();
    dropImageChip(chip);
    syncState();
    commitUndo();
  };

  // Cut/Copy of a selection holding attachment chips writes the serialized text
  // (chips as "[Image #N]" tokens, not their visible labels) plus an HTML flavor
  // referencing the token→path map — so pasting rebuilds the images in this or
  // any other composer, and external apps get the token text. A chip-free
  // selection falls through to native copy/cut. Cut deletes through execCommand
  // so the edit flows through onInput (undo, normalize, sync) like ordinary
  // editing — except a chip-only selection, which WebKit refuses to delete
  // natively (it collapses the selection instead; see selectedChip) and is
  // removed explicitly, keeping its path alive for a plain-text paste-back.
  const handleCopyCut = (e: ClipboardEvent<HTMLDivElement>, cut: boolean) => {
    const editor = editorRef.current;
    if (!editor) return;
    const payload = selectionClipboardPayload(editor, imagePaths.current);
    if (!payload) return;
    e.preventDefault();
    writeClipboardPayload(e.clipboardData, payload);
    if (!cut) return;
    const chip = selectedChip(editor);
    if (chip) {
      commitUndo();
      removeChip(chip);
      leaveRecall();
      syncState(false);
      commitUndo();
    } else if (!deleteSelection(editor, "deleteByCut")) {
      document.execCommand("delete");
    }
  };

  // Backspace/Delete (and ⌃H/⌃D): a whole chip goes as a unit, and a line break,
  // anything behind a caret anchor, or a selection spanning a chip or a break is
  // deleted through the DOM — WebKit's own deletion merges its line blocks across
  // a chip and takes the chip or the whole next line with it. Plain characters
  // delete natively. Returns whether the key was handled.
  const deleteKey = (editor: HTMLDivElement, dir: "backward" | "forward", plain: boolean): boolean => {
    const chip = selectedChip(editor) ?? (dir === "backward" ? chipBeforeCaret(editor) : chipAfterCaret(editor));
    if (chip) {
      deleteImageChip(chip);
      return true;
    }
    if (!plain) return false;
    const inputType = dir === "backward" ? "deleteContentBackward" : "deleteContentForward";
    return deleteSelection(editor, inputType) || deleteBeside(editor, dir);
  };

  // ⌃Y puts back what ⌃K last killed, chips included (with fresh tokens).
  const yank = () => {
    const killed = lastKill();
    if (killed) insertItems(payloadToItems(killed, registerImagePath), false);
  };

  // macOS text bindings WebKit gets wrong around a chip: ⌃A/⌃E stop at it and
  // ⌃K leaves a phantom line behind it, so the field does them itself on the
  // value's logical lines. Returns whether the key was one of them and handled.
  const macCtrlEdit = (editor: HTMLDivElement, key: string): boolean => {
    switch (key) {
      case "a":
        return moveToLineEdge(editor, "backward");
      case "e":
        return moveToLineEdge(editor, "forward");
      case "k":
        return killToLineEnd(editor, (frag) => fragmentClipboardPayload(frag, imagePaths.current));
      case "y":
        yank();
        return true;
      case "h":
        return deleteKey(editor, "backward", true);
      case "d":
        return deleteKey(editor, "forward", true);
      case "b":
        return stepCaret(editor, "backward");
      case "f":
        return stepCaret(editor, "forward");
      default:
        return false;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const editor = editorRef.current;
    if (!editor) return;
    // While the lightbox is open the editor keeps focus, so swallow its keys
    // (the field below must not type/send) and close the preview on Escape — the
    // editor's own stopPropagation would otherwise keep Escape from the modal.
    if (lightbox !== null) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") setLightbox(null);
      return;
    }
    // The field is locked while an action transform runs; swallow keys so a
    // stray Enter/Arrow can't send or recall over the in-flight result.
    if (rewriting()) {
      e.preventDefault();
      return;
    }
    // While the slash menu is open it owns navigation/accept/dismiss, ahead of
    // the Enter-to-send, history-recall, and Escape handlers below. Other keys
    // fall through to normal editing and re-evaluate the menu via onInput.
    if (slashOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setSlashIndex((i) => Math.min(slashItems.length - 1, i + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setSlashIndex((i) => Math.max(0, i - 1));
        return;
      }
      // While an IME candidate is composing, Enter/Tab commits it — let the event
      // fall through untouched (the send path gates itself the same way) instead
      // of accepting a menu row and discarding the composition.
      if ((e.key === "Enter" || e.key === "Tab") && !isImeComposing(e)) {
        e.preventDefault();
        e.stopPropagation();
        const cmd = slashItems[slashIndex];
        if (cmd) insertSlashCommand(cmd, e.key === "Tab" ? "edit" : "insert");
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSlashOpen(false);
        return;
      }
    }
    // The mention menu owns the same keys while open (the slash and mention
    // triggers are mutually exclusive, so at most one is ever open).
    if (mentionOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setMentionIndex((i) => Math.min(mentionItems.length - 1, i + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setMentionIndex((i) => Math.max(0, i - 1));
        return;
      }
      // See the slash menu above: don't hijack an IME-committing Enter/Tab.
      if ((e.key === "Enter" || e.key === "Tab") && !isImeComposing(e)) {
        e.preventDefault();
        e.stopPropagation();
        const item = mentionItems[mentionIndex];
        const folder = e.key === "Tab" ? folderStep(item) : null;
        if (folder) replaceMentionFragmentWith(editor, `@${folder}`);
        else if (item) insertMention(item);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMentionOpen(false);
        return;
      }
    }
    if (takeAgentModeKey(e, { terminalId, agent, guest, asks: agentAsks })) return;
    // Off macOS the field supplies its own Ctrl editing keys and undo, plus the
    // physical forms of the ⌘ chords handled below (composerKeys.ts).
    const chord = composerChord(e.nativeEvent);
    if (chord) {
      e.stopPropagation();
      if (chord === "paste") {
        if (document.execCommand("paste")) e.preventDefault();
        else unlessNativePaste(e.currentTarget, pasteFromClipboard);
        return;
      }
      e.preventDefault();
      if (chord === "undo") edits.undo();
      else if (chord === "redo") edits.redo();
      else if (chord === "newTab") addTab();
      else if (chord === "closeTab") closeTab(activeId.current);
      else if (chord === "deleteBack" && deleteKey(editor, "backward", true)) return;
      else if (chord === "deleteForward" && deleteKey(editor, "forward", true)) return;
      else if (chord === "charBack" && stepCaret(editor, "backward")) return;
      else if (chord === "charForward" && stepCaret(editor, "forward")) return;
      else if (chord === "killLineEnd") killToLineBoundary(editor, "forward");
      else if (chord === "killLineStart") killToLineBoundary(editor, "backward");
      else {
        runComposerEdit(chord);
        scheduleNormalize();
      }
      return;
    }
    // ⌘Z/⌘⇧Z normally arrive through the Edit menu (the listener above); this
    // covers a keydown that still reaches the field. We always own ⌘Z — native
    // undo corrupts this field — so it never falls through.
    if (e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) edits.redo();
      else edits.undo();
      return;
    }
    // ⌘⇧T / ⌘⇧W act on the composer's own tabs while the input is focused. addTab
    // already creates and jumps to the new tab; closeTab no-ops on the last tab
    // (so ⌘⇧W there does nothing) and otherwise adopts the left neighbour. The
    // plain (un-shifted) chords fall through to the app chrome — see the guard below.
    if (e.metaKey && e.shiftKey && !e.ctrlKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "t") {
        e.preventDefault();
        e.stopPropagation();
        addTab();
        return;
      }
      if (k === "w") {
        e.preventDefault();
        e.stopPropagation();
        closeTab(activeId.current);
        return;
      }
    }
    // Ctrl chords are this field's own macOS text bindings (⌃A start of line,
    // ⌃E end, ⌃B back a char, ⌃K kill) — they must not reach the global
    // shortcuts, which treat Ctrl as Cmd and would preventDefault them. ⌘ chords
    // belong to the app: one that must not fire mid-prompt declares
    // `whileTyping: false` at its own registration instead of being listed here.
    // Off macOS app chords carry Ctrl too, so only the field's own keys stop.
    if (composerKeepsCtrlChord(e.nativeEvent)) {
      e.stopPropagation();
      if (isMac && !e.metaKey && !e.altKey && !e.shiftKey && macCtrlEdit(editor, e.key.toLowerCase())) {
        e.preventDefault();
        return;
      }
    }
    // Any caret move can make WebKit inject stray chars around a chip — the
    // explicit stepping below covers the common case, this cleans the rest
    // (word/line jumps, vertical moves, boundaries) before the next paint.
    if (e.key.startsWith("Arrow")) scheduleNormalize();
    // ⌘↵ saves the prompt as a draft instead of sending it (mirrors the send
    // button's split menu). Checked before plain ↵ so the modifier wins.
    if (e.key === "Enter" && (e.metaKey || (e.ctrlKey && !isMac)) && !e.shiftKey && !isImeComposing(e)) {
      e.preventDefault();
      e.stopPropagation();
      withPicks(() => void saveCurrentDraft());
      return;
    }
    // ⌘⇧↵ sends and leaves the chat where it's being read. With no chat over
    // the terminal there's nothing to keep in place, and it stays a new line.
    if (inChat && e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && !isImeComposing(e)) {
      e.preventDefault();
      e.stopPropagation();
      withPrompt(() => void send({ stay: true }));
      return;
    }
    // ⌥↵ opens Send later for the prompt, ⌥⇧↵ queues it for when the agent is
    // done. Checked before plain ↵ and ⇧↵, which would otherwise take the
    // Option chords as a send or a new line.
    if (e.key === "Enter" && e.altKey && !e.metaKey && !e.ctrlKey && !isImeComposing(e)) {
      e.preventDefault();
      e.stopPropagation();
      if (scheduledEdit) {
        sendLater.openForItem(scheduledEdit.item);
        return;
      }
      if (!canQueue) return;
      withPrompt(e.shiftKey ? () => void sendLater.sendWhenDone() : sendLater.openForPrompt);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !isImeComposing(e)) {
      e.preventDefault();
      e.stopPropagation();
      // On macOS ⌃↵ comes through here: Claude's own key to be read right away.
      withPrompt(() => void send({ now: e.ctrlKey }));
      return;
    }
    if (e.key === "Enter" && e.shiftKey && !isImeComposing(e)) {
      e.preventDefault();
      insertLineBreak(editor);
      return;
    }
    if (e.key === "Escape") {
      // Before the agent starts, Escape is the host's: the + popup closes on it.
      if (launching) return;
      // Escape returns focus to the terminal but keeps the input open — it must
      // not dismiss the composer. Over the chat there's no terminal to move to,
      // so it stops a working agent, as Esc in the agent's own terminal does.
      e.preventDefault();
      e.stopPropagation();
      if (askAnswer.target) askAnswer.cancel();
      else if (askChoice.answers.length > 0) askChoice.cancel();
      else if (!inChat) onFocusTerminal();
      else if (openAgent) setOpenAgent(terminalId, null);
      else if (agentWorking && !e.repeat && !isImeComposing(e)) agentStop.stop();
      return;
    }
    // A single Backspace/Delete next to a chip removes the whole image at once —
    // the caret can never sit inside a chip, so partial deletion is impossible.
    // A whole-chip selection (left behind by a body click) is removed too, since
    // WebKit only collapses such a selection on the first press.
    if (e.key === "Backspace" || e.key === "Delete") {
      const plain = !e.altKey && !e.metaKey && !e.ctrlKey;
      if (deleteKey(editor, e.key === "Backspace" ? "backward" : "forward", plain)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    // Step (or extend the selection) across an atomic chip or a caret anchor in
    // one press; WebKit's native navigation stops on the invisible anchor and can
    // leave stray placeholder characters behind.
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.metaKey && !e.altKey && !e.ctrlKey) {
      const dir = e.key === "ArrowLeft" ? "backward" : "forward";
      if (e.shiftKey ? extendSelection(editor, dir) : stepCaret(editor, dir)) {
        e.preventDefault();
        return;
      }
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const edges = caretEdges(editor);
      if (e.key === "ArrowUp" && edges.collapsed && edges.atStart) {
        if (recall(1)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.key === "ArrowDown" && edges.collapsed && edges.atEnd && histIdx.current !== -1) {
        if (recall(-1)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    }
  };

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Clicking the chip's remove button (the icon, shown as "×" on hover) drops
    // the image outright — the easy way to get rid of it.
    const removeBtn = target.closest<HTMLElement>("[data-img-remove]");
    if (removeBtn) {
      e.preventDefault();
      const chip = removeBtn.closest<HTMLElement>("[data-img]");
      if (chip) {
        deleteImageChip(chip);
        dismissPreview();
        editorRef.current?.focus();
      }
      return;
    }
    // Clicking elsewhere on a chip previews it: an image full-window in the
    // lightbox, any other file in the file viewer, which reads a peer
    // terminal's attachment from the host it was uploaded to. A chip with no
    // mapped path (shouldn't happen) falls back to selecting it as a unit so it
    // can still be deleted with Backspace.
    const chip = target.closest<HTMLElement>("[data-img]");
    const mention = chip && mentionOf(chip);
    if (chip && mention) {
      e.preventDefault();
      dismissPreview();
      const { path, line = 0, root = cwd } = mention.spec.source ?? {};
      if (mention.spec.kind === "file" && path) openFileViewer({ absPath: joinAbs(root, path), line, col: 0, projectRoot: root });
      else openChipCard(chip);
      return;
    }
    if (chip) {
      e.preventDefault();
      const path = imagePaths.current.get(Number(chip.dataset.img));
      if (!path || chip.dataset.gone !== undefined) {
        selectChip(chip);
        return;
      }
      dismissPreview();
      if (isImagePath(path)) {
        const lost = new Set(goneChips(e.currentTarget).map((c) => Number(c.dataset.img)));
        const shown = [...presentImageTokens(e.currentTarget)].filter((t) => !lost.has(t));
        const all = shown.map((t) => imagePaths.current.get(t));
        const paths = [...new Set(all.filter((p): p is string => !!p && isImagePath(p)))];
        setLightbox({ paths, start: paths.indexOf(path) });
      } else {
        openFileViewer({
          absPath: peerSlug ? prefixRoot(peerSlug, path) : path,
          line: 0,
          col: 0,
          projectRoot: cwd,
        });
      }
      return;
    }
    // A click lands the caret where WebKit mispaints it — flush against a chip —
    // or a selection gesture starts at one; seat it once the click settles.
    requestAnimationFrame(() => {
      const editor = editorRef.current;
      if (editor) settleSelection(editor);
    });
  };

  const handleHover = (e: MouseEvent<HTMLDivElement>) => {
    // A held button means a drag/selection gesture, not a hover.
    if (e.buttons !== 0) return;
    const target = e.target as HTMLElement;
    const chip = target.closest<HTMLElement>("[data-img]") ?? memoryPillAt(target);
    if (chip === hoverChip.current) return;
    hoverChip.current = chip;
    if (!chip) {
      setPreview(null);
      return;
    }
    if (chip.dataset.memchip !== undefined) {
      setPreview({ kind: "memory", id: chip.dataset.memchip, rect: memoryPillRect(chip) });
      return;
    }
    const mention = mentionOf(chip);
    if (mention) {
      setPreview({ kind: "chip", ...mention, rect: chip.getBoundingClientRect() });
      return;
    }
    const path = imagePaths.current.get(Number(chip.dataset.img));
    setPreview(
      path && isImagePath(path)
        ? { kind: "image", path, gone: chip.dataset.gone !== undefined, rect: chip.getBoundingClientRect() }
        : null,
    );
  };

  // The placeholder is absolutely positioned over the editor's first line, so
  // both must share identical font metrics or the placeholder drifts.
  const textStyle = { fontSize: inputFontSize, lineHeight: look.lineHeight, fontFamily: look.font };
  const fieldStyle = { ...textStyle, maxHeight: expand.maxHeight };

  const busy = rewrite !== null;
  const shell = !busy && !answer.kind && !askAnswer.target && !shellAtPrompt && runsAsShell(agentName, lead);
  const fieldClass = `block w-full overflow-y-auto whitespace-pre-wrap break-words bg-transparent text-[var(--composer-fg)] outline-none [overflow-wrap:anywhere] ${look.field} ${shell ? "pr-36" : expand.tall ? "pr-10" : ""}`;
  // A prompt typed into the turn under way, which these agents take at their next step.
  const midTurn = agentWorking && canQueue && !shell && !forwardTo && isAgentSessionProvider(agentName);
  const showActions = ai.anyAvailable && !guest;

  return (
    <div
      data-toast-floor={launching ? undefined : ""}
      className={`composer-terminal-surface ${look.strip}`}
    >
      {tabView.length > 1 && (
        <ComposerTabStrip
          tabs={tabView}
          activeId={activeTabId}
          onSelect={switchTab}
          onClose={closeTab}
          onAdd={addTab}
          onReorder={reorderTabs}
        />
      )}
      <ComposerQueue historyKey={historyKey} label={targetLabel} />
      {scheduledEdit && <ScheduledEditBar item={scheduledEdit.item} onCancel={scheduledEdit.cancel} />}
      {openAgent && !askAnswer.target && (
        <ComposerAgentBanner
          agent={openAgent}
          main={providerMeta(agentName).short}
          forwards={forwardTo !== undefined}
          onBack={() => setOpenAgent(terminalId, null)}
        />
      )}
      {askAnswer.target && (
        <ComposerAskBanner
          target={askAnswer.target}
          canSend={!blank}
          onApprove={approveAnswer}
          onCancel={askAnswer.cancel}
        />
      )}
      {askChoice.answers.length > 0 && (
        <ComposerAskChoice
          agent={agent || "The agent"}
          answers={askChoice.answers}
          canSend={!blank}
          onPick={(picked) => withPrompt(() => sendWith(picked))}
          onCancel={() => {
            askChoice.cancel();
            editorRef.current?.focus();
          }}
        />
      )}
      <div
        className={`rounded-xl p-px ${look.ring} ${
          busy
            ? "[background:conic-gradient(from_var(--gradient-angle),#6366f1,#a855f7,#ec4899,#06b6d4,#6366f1)] animate-[gradient-spin_3s_linear_infinite]"
            : ""
        }`}
      >
      <div
        ref={containerRef}
        data-composer-box
        data-dictation-scope
        data-dictation-project={projectName}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer?.types ?? []).includes("Files")) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!next || !e.currentTarget.contains(next)) setDragOver(false);
        }}
        onDrop={handleDrop}
        className={`relative rounded-xl bg-[var(--composer-surface)] transition-colors ${look.box} ${
          busy
            ? "border border-transparent"
            : askAnswer.target
              ? "border border-[var(--accent-amber)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-amber)_16%,transparent)]"
              : answer.kind
                ? "border border-[var(--accent-violet)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-violet)_16%,transparent)]"
                : shell
                  ? "border border-[var(--accent-pink)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-pink)_16%,transparent)]"
                  : "border border-[var(--composer-border)] focus-within:border-[var(--composer-border-focus)]"
        }`}
      >
        {dragOver && <TerminalDropOverlay compact label="Drop files to add" />}
        {launch?.header}
        <ComposerReadAloudBar docked={shown && focused && !launching} terminalId={terminalId} projectName={projectName} />
        <div className={`relative ${liveWords ? "grid grid-cols-[minmax(0,1fr)]" : ""}`}>
        <div
          ref={editorRef}
          contentEditable={!busy}
          suppressContentEditableWarning
          data-terminal-composer
          data-text-scope=""
          role="textbox"
          aria-multiline="true"
          aria-label={`Send to ${targetLabel}`}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          onInput={(e) => {
            leaveRecall();
            const editor = editorRef.current;
            // Never restructure the text an IME is still composing; it settles
            // on compositionend.
            if (editor && !(e.nativeEvent as InputEvent).isComposing) normalizeComposer(editor);
            edits.noteEdit(e.nativeEvent as InputEvent);
            syncState();
            if (editor) highlightCommand(editor, isSlashCommand, memorySessionIds);
            updateSlashMenu();
            updateMentionMenu();
            updateHint();
          }}
          onCompositionEnd={() => {
            const editor = editorRef.current;
            if (editor && normalizeComposer(editor)) syncState();
          }}
          onFocus={() => {
            refreshMentions();
          }}
          onBlur={() => {
            setSlashOpen(false);
            setMentionOpen(false);
            setHint(null);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onCopy={(e) => handleCopyCut(e, false)}
          onCut={(e) => handleCopyCut(e, true)}
          onClick={handleClick}
          onMouseOver={handleHover}
          onMouseLeave={dismissPreview}
          onScroll={dismissPreview}
          style={fieldStyle}
          className={`${fieldClass} ${liveWords ? "opacity-0 [grid-area:1/1]" : ""}`}
        />
        {liveWords && <DictationLiveWords editorRef={editorRef} style={fieldStyle} className={`${fieldClass} [grid-area:1/1]`} />}
        {shell && <ComposerShellSign />}
        {expand.tall && <ComposerExpandButton expanded={expand.expanded} onToggle={expand.toggle} lower={shell} />}
        {blank && !liveWords && (
          <div
            style={textStyle}
            className={`pointer-events-none absolute truncate text-[var(--composer-fg-muted)] ${look.placeholder}`}
          >
            {askAnswer.target
              ? askAnswerPlaceholder(agent, askAnswer.target.option)
              : forwardTo !== undefined
                ? `Message ${forwardTo}…`
                : launch && !answer.kind
                  ? launch.placeholder
                  : composerPlaceholder({ label: targetLabel, agent, started: agentStarted, answer: answer.kind, asked, midTurn })}
          </div>
        )}
        </div>
        {hint && !liveWords && (
          <div
            aria-hidden
            style={{ fontSize: inputFontSize, fontFamily: look.font, left: hint.left, top: hint.top, height: hint.height, lineHeight: `${hint.height}px` }}
            className="pointer-events-none absolute whitespace-pre text-[var(--composer-fg-muted)]"
          >
            {hint.text}
          </div>
        )}
        <ComposerTodoStrip todoId={todoHere} projectName={projectName} terminalId={terminalId} onDetach={detachTodo} />
        <SendLaterStrip historyKey={historyKey} editing={scheduledEdit?.item.id} />
        {launch?.blocked}
        <ComposerToolbar
          boxRef={containerRef}
          editorRef={editorRef}
          history={{
            terminalId: historyKey,
            projectName,
            terminalLabel: targetLabel,
            onPick: loadFromHistory,
            onSend: sendFromHistory,
          }}
          onNewInput={addTab}
          onAttach={guest ? null : () => void attachFiles()}
          actions={
            showActions
              ? {
                  enabledActions,
                  busy,
                  onStop: rewrite && !outcome ? rewrite.stop : undefined,
                  canRun: !disabled,
                  cliLabel: ai.cliLabel,
                  onRun: runAction,
                  selection: refineSelection,
                  onManage: () => setActionsModalOpen(true),
                }
              : null
          }
          memory={
            memoryAvailable && !guest
              ? {
                  projectName,
                  sessions: memorySessions,
                  infoById: memorySessionById,
                  attached: memory,
                  onOpen: reloadMemorySessions,
                  onPick: insertMemorySession,
                  onView: onOpenMemorySession && ((item) => onOpenMemorySession(item.insert)),
                  onRename: (item, name) => void renameMemorySession(item, name),
                  onDelete: (item) => void deleteMemorySession(item),
                  onDetach: onDetachMemory,
                }
              : null
          }
          model={
            switchCli
              ? {
                  cli: switchCli,
                  pick: modelPick,
                  name: switchCli === "claude" ? modelName : "",
                  applying: modelSwitch.applying,
                  onOpen: modelSwitch.refresh,
                  machine: modelSwitch.machine,
                  onPick: modelSwitch.apply,
                }
              : null
          }
          aside={launch?.controls}
          fork={{ canFork, onFork, canForkCopy, onForkCopy }}
          saveCommand={slashCli && lpmProject !== null ? { disabled, onSave: saveAsCommand } : null}
          answer={{ kind: answer.kind, tools: answer.tools, turnOff: answer.turnOff, agent: slashCli }}
          send={{
            // An agent not started yet starts with nothing typed too.
            disabled: (disabled && !launching && !askAnswer.clears) || !!launch?.blocked,
            busy: busy || heldPrompts.includes(activeTabId) || savingImages,
            label: scheduledEdit ? "Save" : launch?.label,
            scheduled: scheduledEdit
              ? {
                  onSendNow: () => withPrompt(scheduledEdit.sendNow),
                  onNewTime: () => sendLater.openForItem(scheduledEdit.item),
                }
              : undefined,
            onSend: () => withPrompt(() => void send()),
            onSaveDraft: () => withPicks(() => void saveCurrentDraft()),
            onSendInPlace: inChat ? () => withPrompt(() => void send({ stay: true })) : undefined,
            // A video or an image is asked of this tab's agent, not kept for later.
            saveTodo: !prompting || answer.kind
              ? undefined
              : { run: () => withPicks(() => void saveAsTodo()), hint: `For later, in ${todoList}` },
            sendWhenDone: canQueue
              ? { run: () => withPrompt(() => void sendLater.sendWhenDone()), hint: sendLater.whenDoneHint }
              : undefined,
            onSendLater: canQueue ? () => withPrompt(sendLater.openForPrompt) : undefined,
            // A video or an image is asked of this tab's agent and
            // made once: it isn't handed to another tab or run in copies.
            onSendElsewhere: !prompting || answer.kind
              ? undefined
              : () =>
                  withPrompt(() => {
                    const editor = editorRef.current;
                    elsewhere.open({
                      text: editor ? serializeEditor(editor) : "",
                      imageCount: editor ? presentImageTokens(editor).size : 0,
                    });
                  }),
            onSendInFork:
              !prompting || answer.kind || !canFork ? undefined : () => withPrompt(() => void elsewhere.toFork()),
            onRunInDuplicates:
              !prompting || answer.kind || !onRunInDuplicates ? undefined : (count) => withPrompt(() => void runInDuplicates(count)),
            answer: answer.kind,
            quality: answer.quality,
            subjects: videoIdle ? { items: videoSubjects, onPick: (s) => void sendVideoSubject(s) } : undefined,
          }}
          stop={agentWorking ? { onStop: agentStop.stop, keys: stopKeys(inChat), stopping: agentStop.stopping } : undefined}
          draftsOpen={sendLater.draftsOpen}
          onDraftsClose={sendLater.closeDrafts}
        />
      </div>
      </div>
      <SendToTerminalModal
        open={elsewhere.target !== null}
        onClose={elsewhere.close}
        sourceProject={projectName}
        sourceTerminalId={terminalId}
        prompt={elsewhere.target ?? NO_PROMPT}
        sourceAgent={agentName}
        busy={elsewhere.busy}
        onPick={(row, mode) => void elsewhere.toTab(row, mode)}
        onPickSeveral={(rows) => void elsewhere.toTabs(rows)}
      />
      {sendLater.picker && (
        <SendLaterPopover
          anchorRef={containerRef}
          picker={sendLater.picker}
          {...pickerLimitSource(sendLater.picker, projectName, agentName, projectIsRemote, terminalId)}
          onPick={(at, kind, choice, repeatMs) => void sendLater.pick(at, kind, choice, repeatMs)}
          onClose={(refocus) => {
            sendLater.close();
            if (refocus) editorRef.current?.focus();
          }}
        />
      )}
      {preview?.kind === "image" && (
        <ImagePreviewPopover path={preview.path} anchor={preview.rect} slug={peerSlug} gone={preview.gone} />
      )}
      {preview?.kind === "memory" && (
        <MemoryPreviewPopover session={memorySessionById.get(preview.id)} anchor={preview.rect} />
      )}
      {preview?.kind === "chip" && !chipCard && (
        <ComposerChipPreview text={preview.text} spec={preview.spec} anchor={preview.rect} />
      )}
      {chipCard && cardMention && (
        <ComposerChipCard
          key={cardMention.text}
          text={cardMention.text}
          spec={cardMention.spec}
          anchor={chipCard.rect}
          env={{ projectName, cwd }}
          onReplace={(next) => replaceChip(chipCard.chip, next)}
          onShowAsText={() => showChipAsText(chipCard.chip, cardMention)}
          onRemove={() => {
            deleteImageChip(chipCard.chip);
            setChipCard(null);
            editorRef.current?.focus();
          }}
          onClose={() => setChipCard(null)}
        />
      )}
      {lightbox && (
        <ImageLightbox
          paths={lightbox.paths}
          start={lightbox.start}
          onClose={() => setLightbox(null)}
          slug={peerSlug}
        />
      )}
      {slashOpen && (
        <SlashCommandMenu
          commands={slashItems}
          selectedIndex={slashIndex}
          anchorRect={slashRect}
          onSelect={(cmd) => insertSlashCommand(cmd)}
          onHoverIndex={setSlashIndex}
          onManage={lpmProject !== null ? manageCommands : undefined}
        />
      )}
      {mentionOpen && (
        <MentionMenu
          items={mentionItems}
          selectedIndex={mentionIndex}
          anchorRect={mentionRect}
          onSelect={insertMention}
          onHoverIndex={setMentionIndex}
          hint={
            mentionMode === "at" && !mentionItems.some((it) => it.children) && mentionItems.some((it) => folderStep(it))
              ? `${enterHint()} mention · ${tabHint()} open folder`
              : undefined
          }
          footer={mentionMode === "cmdArg" ? "Type a new name or leave blank to create a new memory" : undefined}
          projectName={projectName}
        />
      )}
      <ComposerActionsModal open={actionsModalOpen} onClose={() => setActionsModalOpen(false)} />
      <ComposerVariantsModal
        open={variantList !== null && shown}
        actionLabel={rewrite?.label ?? ""}
        variants={variantList ?? NO_VARIANTS}
        onChoose={finishRewrite}
        onClose={() => finishRewrite()}
      />
    </div>
  );
}

// Whose limit the picker offers to wait out: the prompt's own when moving one
// already scheduled (it may belong to another terminal), else this terminal's.
function pickerLimitSource(
  picker: SendLaterPicker,
  projectName: string,
  agentName: string,
  remote: boolean,
  terminalId: string,
): { projectName: string; agent: LimitAgent | null; terminalId?: string } {
  if (picker.mode !== "reschedule") {
    return { projectName, agent: limitAgentFor(agentName, remote), terminalId };
  }
  const item = picker.item;
  const itemRemote =
    useAppStore.getState().projects.find((p) => p.name === item.projectName)?.isRemote ?? false;
  return { projectName: item.projectName, agent: limitAgentFor(item.agent, itemRemote) };
}

// Raw byte length a base64 string decodes to, for the peer upload size gate —
// avoids decoding the whole payload just to measure it.
function base64ByteLength(b64: string): number {
  if (b64.length === 0) return 0;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return (b64.length * 3) / 4 - padding;
}

function blobToBase64(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === "string" ? reader.result : "";
      resolve(url.split(",")[1] ?? null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

