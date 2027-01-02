import { useRef, useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Terminal, type IDisposable, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { SerializeAddon } from "@xterm/addon-serialize";
import {
  EventsOn,
} from "../../bridge/runtime";
import {
  ResizeTerminal,
  AckTerminalData,
  ReadClipboardFiles,
  ReadClipboardImage,
  ReadClipboardText,
  SaveClipboardImage,
  SetClipboardText,
  IsTerminalRemote,
  PeerTermAttach,
  PeerTermDetach,
  UploadAndQuoteForTerminal,
  UploadClipboardImageForTerminal,
} from "../../bridge/commands";
import { sendTerminalInput, shellQuote } from "../terminal-io";
import { inPassiveColumn } from "../sideBySide";
import { quoteImagePathForPaste } from "../composerValue";
import { canFitHost, getTerminalTheme, isAtBottom, openTerminalLink, TERMINAL_FONT_FAMILY } from "./terminal-utils";
import { hearTerminal } from "./terminal/keptReplay";
import { learnShellPrompt, noticeProgram } from "./terminal/learnShellPrompt";
import { isFullReplay, replayAnswers } from "./terminal/replayAnswers";
import { copyTerminalSelection, handleCopyShortcut, handleNativeCopy, handleSelectAllShortcut, handleClearShortcut, isCopyShortcut, isPasteShortcut } from "./terminal/copySelection";
import { selectionCopyKey } from "./terminal/selectionCopyKey";
import { numpadEnterAsEnter } from "./terminal/numpadEnter";
import { handleMacLineEdit, terminalYieldsToApp } from "./terminal/terminalKeys";
import { readBackendImage, readPasteContent } from "./terminal/clipboardRead";
import { isLinux, isMac, isWindows } from "../platform";
import { ConsoleContextMenu } from "./terminal/ConsoleContextMenu";
import { quoteSelectionInPrompt } from "./terminal/quoteInPrompt";
import { ArrowDownIcon } from "./terminal/icons";
import { coveredSize, shownElsewhere } from "./terminal/coveredSize";
import { notifyPaneOutput } from "./terminal/paneOutput";
import { followPtySize } from "./terminal/followPtySize";
import { applyFilterQuery, FilterMirror } from "./terminal/FilterMirror";
import {
  clearFind,
  runFind,
  watchFindResults,
  type FindDirection,
  type FindOptions,
  type FindOutcome,
  type FindResults,
  type FindTarget,
} from "./terminal/terminalFind";
import { noteAgentGone, notePastesMarked } from "../agentStarting";
import { deliverInput, IMAGE_EXT_RE } from "./terminal/deliverInput";
import { showImageSaveError } from "./terminal/imageSaveError";
import { commandAbove, followCommands, lastCommandOutput, type CommandOutput } from "./terminal/commandOutput";
import { CommandStrip } from "./terminal/CommandStrip";
import { screenText } from "./terminal/screenText";
import { appCopy } from "./terminal/appCopy";
import { registerPathLinkProvider } from "./terminal/pathLinkProvider";
import { HoveredLink, OUTSIDE_ONLY, type OutputLink, type PageOpeners } from "./terminal/terminalLinks";
import { registerCommandLinkProvider } from "./terminal/commandLinkProvider";
import { installLinkHoverRefresh } from "./terminal/linkHoverRefresh";
import { holdMouseModesWhileDragging } from "./terminal/holdMouseModesWhileDragging";
import { steadyClicks } from "./terminal/steadyClicks";
import { registerFileDropHandler } from "../fileDrop";
import { useCommandAbove } from "../hooks/useCommandAbove";
import { useTerminalFont } from "../hooks/useTerminalFont";
import { useTerminalCommands } from "../store/terminalCommands";
import { isPeerName, PEER_UPLOAD_MAX_BYTES } from "../peer/markers";
import { uploadPeerFiles } from "../peer/uploadFiles";
import { reclaimPeerSession } from "../peer/retainedSessions";
import { relaunchNoticePlacer, takeRelaunchNotice } from "../peer/relaunchNotices";
import { discardCarriedOutput, outputOf, restoreCarriedOutput } from "./terminal/carriedOutput";
import { onTerminalExit } from "./terminal/terminalExit";
import { openedByOtherMacJustNow } from "../peer/openedByOtherMac";
import { SSH_TRANSPORT_EXIT_CODE } from "../reconnect";
import {
  IS_MIRROR_WINDOW,
  REALM,
  broadcastMirrorSize,
  onMirrorSize,
  broadcastMirrorDesired,
  onMirrorDesired,
  onMirrorSnapshotRequest,
  replyMirrorSnapshot,
  requestMirrorSnapshot,
  onMirrorSnapshot,
  broadcastMirrorAcking,
  onMirrorAcking,
  type MirrorSize,
} from "../mirror";
import {
  adoptControlOwner,
  amControlOwner,
  onControlChange,
  isOwnedByDetachedWindow,
} from "../store/terminalControl";
import { useControlRevealResync } from "../hooks/terminals/useControlRevealResync";
import {
  TerminalPresentControl,
  TerminalUnpresentControl,
  TerminalClaimControl,
} from "../../bridge/commands";
import { useEndedTerminals } from "../store/endedTerminals";
import { hearStorageFull, useTerminalStorageFull } from "../store/terminalStorageFull";
import { provideDeliverToPane, terminalTarget } from "../store/terminalTargets";
import "@xterm/xterm/css/xterm.css";
import { MACHINE } from "../machineWords";
import { HistoryAddon } from "../terminalHistory";

// Cross-window flow-control ack authority (one window acks a PTY's output; two
// desync the shared counter). Window-level state shared by every session.
//
// Mirror-side: this window is the acker while it's focused AND visible — then
// it's not OS-throttled, so its acks keep the producer flowing in real time.
// Owner-side: mirrorIsAckAuthority tracks whether a mirror currently owns acking
// so the owner can defer. Both default to "owner acks", so a window with no
// mirror behaves exactly as before.
let mirrorAmAckAuthority = false;
let mirrorIsAckAuthority = false;
if (IS_MIRROR_WINDOW) {
  const publishAcking = () => {
    const next = document.hasFocus() && !document.hidden;
    if (next === mirrorAmAckAuthority) return;
    mirrorAmAckAuthority = next;
    broadcastMirrorAcking(next);
  };
  window.addEventListener("focus", publishAcking);
  window.addEventListener("blur", publishAcking);
  document.addEventListener("visibilitychange", publishAcking);
  window.addEventListener("beforeunload", () => {
    if (mirrorAmAckAuthority) broadcastMirrorAcking(false);
  });
  publishAcking();
} else {
  onMirrorAcking((acking) => {
    mirrorIsAckAuthority = acking;
  });
  // Safety net: whenever this owner window is focused, it acks — no other window
  // can be the ack authority (macOS focuses one at a time). This also clears a
  // stale claim left by a mirror that closed without broadcasting a release.
  window.addEventListener("focus", () => {
    mirrorIsAckAuthority = false;
  });
}

export interface InteractivePaneHandle {
  clear: () => void;
  find: (query: string, direction: FindDirection, options: FindOptions) => FindOutcome;
  watchFind: (onResults: (results: FindResults) => void) => () => void;
  clearSearch: () => void;
  setFilter: (query: string | null, onCount?: (count: number) => void) => void;
  findTarget: () => FindTarget | null;
  scrollToBottom: () => void;
  focus: () => void;
  // Returns false when the target session is gone or its process has exited,
  // so callers can warn instead of dropping the text into a dead PTY. Pass an
  // array to deliver the parts as separate, sequential pastes (used so image
  // paths land at the cursor in order rather than being front-loaded).
  submitInput: (input: string | string[], now?: boolean) => boolean;
}

interface InteractivePaneProps {
  terminalId: string;
  visible?: boolean;
  /** Hidden behind another view of the tab; showing again refocuses like a tab switch. */
  covered?: boolean;
  fontSize?: number;
  onScrollStateChange?: (atBottom: boolean) => void;
  themeOverride?: ITheme | null;
  onExit?: (exitCode: number) => void;
  cwd?: string;
  sshRoot?: string;
  // Where the web addresses in its output can open.
  pages?: PageOpeners;
  // Find or the filter is open on it.
  finding?: boolean;
  ref?: Ref<InteractivePaneHandle>;
}

// Flow control: ack in batches to reduce IPC calls (matches VS Code's approach)
const ACK_SIZE = 5000;
const HIDDEN_BACKLOG_CAP = 2 * 1024 * 1024;

// A copy this soon after a selection gesture reported to a mouse-owning app
// asks the app to copy its own selection (Ctrl+C, which Claude Code and Codex
// both copy on). The on-screen copy hint is what verifies the selection is
// still alive at fire time; the window just bounds how long a stale gesture can
// authorize one, since a bare Ctrl+C doubles as an interrupt.
const APP_SELECTION_WINDOW_MS = 60000;
// An app may write the clipboard only on the heels of the user's own input to
// its terminal (a copy is always an answer to a keystroke or click there).
// Anything later — or from a session the user isn't touching — is dropped.
const APP_CLIPBOARD_INPUT_WINDOW_MS = 15000;
// The terminal modes a program turns on to have pastes marked, and to hear of focus.
const MARKED_PASTES = 2004;
const FOCUS_REPORTS = 1004;

// Serialized so two copies arriving close together can't land out of order
// and leave the clipboard holding the older payload.
let clipboardWriteChain: Promise<void> = Promise.resolve();
function writeAppClipboard(text: string): void {
  clipboardWriteChain = clipboardWriteChain
    .then(() => SetClipboardText(text))
    .catch(() => {});
}

function getTerminalRemote(id: string): Promise<boolean> {
  return interactiveSessions.get(id)?.remote ?? Promise.resolve(false);
}

// Global file drop handler — routes drops to the pane under the cursor
let fileDropInitialized = false;
function initFileDrop() {
  if (fileDropInitialized) return;
  fileDropInitialized = true;
  registerFileDropHandler("terminals", (x, y, paths) => {
    const id = terminalIdAtPoint(x, y);
    if (!id) return false;
    // A remote (peer) terminal runs on another Mac, where these paths don't
    // exist: send the bytes and paste the host paths that come back.
    if (isPeerName(id)) {
      pastePeerUploads(id, paths);
      return true;
    }
    getTerminalRemote(id).then((remote) => {
      if (remote) {
        UploadAndQuoteForTerminal(id, paths)
          .then((text) => pasteToTerminal(id, text))
          .catch((err) => writeTerminalError(id, err));
      } else {
        pasteToTerminal(id, formatPastedPaths(paths));
      }
    });
    return true;
  });
}

function terminalIdAtPoint(x: number, y: number): string | undefined {
  const top = document.elementFromPoint(x, y);
  const hit = top?.closest<HTMLElement>("[data-terminal-id]");
  if (hit) return hit.dataset.terminalId;
  // A modal sits above the panes; don't route a drop on it to a hidden pane.
  if (top?.closest("[data-modal-overlay]")) return undefined;
  // Fallback: elementFromPoint can miss the pane if an overlay sits above it —
  // scan pane rects directly.
  for (const pane of document.querySelectorAll<HTMLElement>(
    "[data-terminal-id]",
  )) {
    const r = pane.getBoundingClientRect();
    if (
      r.width > 0 &&
      r.height > 0 &&
      x >= r.left &&
      x < r.right &&
      y >= r.top &&
      y < r.bottom
    ) {
      return pane.dataset.terminalId;
    }
  }
  return undefined;
}

// Cached xterm instances keyed by terminalId; survive component remount
// (e.g. a pane split) so scrollback and PTY subscriptions stay intact.
interface InteractiveSession {
  term: Terminal;
  fit: FitAddon;
  search: SearchAddon | null;
  serialize: SerializeAddon | null;
  host: HTMLDivElement;

  sessionDead: boolean;
  // The pty itself reported an exit. Distinct from sessionDead, which this side
  // also latches for reasons the pty knows nothing about.
  exited: boolean;
  remote: Promise<boolean>;

  lastOutputAt: number;
  delivering: boolean;

  cwd: string;
  // The SSH project the terminal is in, by its folder on the host.
  sshRoot: string;
  hoveredLink: HoveredLink;
  pathLinkDisposable: IDisposable | null;
  commandLinkDisposable: IDisposable | null;
  osc52Disposable: IDisposable | null;
  commandsDisposable: IDisposable | null;
  mouseModesDisposable: IDisposable | null;
  clicksDisposable: IDisposable | null;

  // Copy routed to the mouse-owning app (Ctrl+C while it holds a selection);
  // exposed so the context menu shares the ⌘C path's gates.
  canAppCopy: () => boolean;
  tryAppCopy: () => boolean;

  // Geometry provenance, for repairBlindScreen: whether the emulator has been
  // fitted to a laid-out container at least once, and whether output was applied
  // before that ever happened (so the screen was drawn at a width nothing chose).
  // Both stay false in a mirror window, which renders at the owner's size rather
  // than fitting, and drops output while hidden instead of applying it.
  fitted: boolean;
  blindOutput: boolean;

  // Whether this window is currently showing this terminal as its active,
  // visible tab (set by the React mount from the `visible` prop). Note this is
  // TRUE even when the pane sits display:none behind the "take control"
  // placeholder — so a focus-claim can fire for a placeholder view, which
  // `offsetParent`/`isLaidOut` (both false there) could not detect.
  presenting: boolean;

  // Installed by the current React mount, cleared on unmount so callbacks
  // closing over stale component state don't fire.
  onScrollState?: (atBottom: boolean) => void;
  onExit?: (exitCode: number) => void;
  // Run after the buffer is cleared so a live filter overlay refreshes too.
  onAfterClear?: () => void;
  themeOverride: ITheme | null;

  // Marks the session disconnected (same path onData uses on a failed write).
  handleWriteError?: () => void;
  // Force this owner to (re)drive the PTY to its current xterm size. Needed when
  // this window becomes the control owner: a no-op fit() emits no onResize, so
  // the size would otherwise never reach the PTY.
  reassertSize?: () => void;
  // Size the PTY while this window shows its chat in place of it.
  resizeCovered?: (size: MirrorSize) => void;
  destroy: () => void;
}

const interactiveSessions = new Map<string, InteractiveSession>();
export { interactiveSessions };
provideDeliverToPane((terminalId, input, now) => {
  const session = interactiveSessions.get(terminalId);
  return session ? deliverInput(session, terminalId, input, now) : undefined;
});

function disposeSession(s: InteractiveSession) {
  s.destroy();
  s.pathLinkDisposable?.dispose();
  s.commandLinkDisposable?.dispose();
  s.osc52Disposable?.dispose();
  s.commandsDisposable?.dispose();
  s.mouseModesDisposable?.dispose();
  s.clicksDisposable?.dispose();
  s.term.dispose();
  s.host.remove();
}

export function isInteractivePaneSessionDead(terminalId: string): boolean {
  return interactiveSessions.get(terminalId)?.sessionDead ?? false;
}

/** Whether a terminal has a live pane session at all. Distinct from
 *  isInteractivePaneSessionDead, which reads a *known* session's state and so
 *  answers false for one that was never registered or has been disposed. */
export function hasInteractivePaneSession(terminalId: string): boolean {
  return interactiveSessions.has(terminalId);
}

/** When the pane last received output, or last finished drawing it (a
 *  performance.now() stamp; 0 for no session). Cheap enough to poll, so a reader
 *  of the pane's text can re-read only when something actually changed instead
 *  of on every tick. */
export function interactivePaneOutputAt(terminalId: string): number {
  return interactiveSessions.get(terminalId)?.lastOutputAt ?? 0;
}

// Plain-text snapshot of a terminal's screen plus up to `maxLines` scrollback
// rows, so a long-lived session can't dump its whole history into a prompt.
// Returns "" when there's no live session.
export function captureInteractivePaneLog(terminalId: string, maxLines: number): string {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return "";
  try {
    return screenText(term, maxLines);
  } catch {
    return "";
  }
}

/** The last command a terminal's shell finished, with up to `maxLines` of its output. */
export function captureLastCommand(terminalId: string, maxLines: number): CommandOutput | null {
  const term = interactiveSessions.get(terminalId)?.term;
  return term ? lastCommandOutput(term, maxLines) : null;
}

// One MutationObserver and one getComputedStyle per theme flip. Per-host
// lookups would be both wasteful (every session resolves through the same
// :root cascade) and wrong for detached hosts during the split-remount gap.
let themeObserver: MutationObserver | null = null;
function ensureThemeObserver() {
  if (themeObserver) return;
  themeObserver = new MutationObserver(() => {
    const theme = getTerminalTheme();
    for (const s of interactiveSessions.values()) {
      if (!s.themeOverride) s.term.options.theme = theme;
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
}

export function disposeInteractivePaneSession(terminalId: string) {
  discardCarriedOutput(terminalId);
  useTerminalStorageFull.getState().forget(terminalId);
  const s = interactiveSessions.get(terminalId);
  if (!s) return;
  disposeSession(s);
  interactiveSessions.delete(terminalId);
  useEndedTerminals.getState().forget(terminalId);
  // The mirror of the attach below: the screen this id's stream was being applied
  // to is gone, so the peer client must stop re-subscribing it on every reconnect
  // and must forget the offset it would otherwise resume from — resuming into a
  // screen that no longer exists delivers only the bytes since, onto nothing. A
  // mirror shares this window's peer client and never subscribed itself, so it
  // never detaches either.
  if (isPeerName(terminalId) && !IS_MIRROR_WINDOW) {
    PeerTermDetach(terminalId).catch(() => {});
  }
}

// Vite HMR: dispose cached xterm sessions and the theme observer. The shared
// fileDrop registry handles its own deregistration. Sessions go through the
// public dispose so a peer terminal also detaches — the replacement module builds
// blank emulators, which the peer client must reseed in full rather than resume.
const viteHot = (
  import.meta as ImportMeta & { hot?: { dispose: (cb: () => void) => void } }
).hot;
if (viteHot) {
  viteHot.dispose(() => {
    fileDropInitialized = false;
    for (const id of [...interactiveSessions.keys()]) {
      disposeInteractivePaneSession(id);
    }
    interactiveSessions.clear();
    themeObserver?.disconnect();
    themeObserver = null;
  });
}

// Must be called during the paste event — items are invalidated after.
function extractImageBlob(
  items: DataTransferItemList,
): { blob: File; mimeType: string } | null {
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const blob = item.getAsFile();
      if (blob) return { blob, mimeType: item.type };
    }
  }
  return null;
}

function saveImageBlob(terminalId: string, blob: Blob, mimeType: string) {
  const peer = isPeerName(terminalId);
  // A remote (peer) terminal caps the image so its base64 stays under the peer
  // link's frame limit; the upload command runs on the host and returns a path
  // the host pane can read.
  if (peer && blob.size > PEER_UPLOAD_MAX_BYTES) {
    writeTerminalError(terminalId, `image too large to send to a remote ${MACHINE.noun} (max 8 MB)`);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result as string;
    const b64 = dataUrl.split(",")[1];
    if (!b64) return;
    getTerminalRemote(terminalId).then((remote) => {
      if (remote || peer) {
        UploadClipboardImageForTerminal(terminalId, b64, mimeType)
          .then((text) => pasteToTerminal(terminalId, text))
          .catch((err) => writeTerminalError(terminalId, err));
      } else {
        // A bare Windows path loses its backslashes to the shell's escaping.
        SaveClipboardImage(b64, mimeType)
          .then((filePath) => pasteToTerminal(terminalId, isWindows ? formatPastedPaths([filePath]) : filePath))
          .catch((err) => showImageSaveError(err));
      }
    });
  };
  reader.readAsDataURL(blob);
}

// A single image path goes in as one bare word so a path-detecting receiver can
// stat it, double-quoted only when it holds whitespace (see
// quoteImagePathForPaste); everything else is shell-quoted for shell users.
function formatPastedPaths(paths: string[]): string {
  if (paths.length === 1 && IMAGE_EXT_RE.test(paths[0])) {
    return quoteImagePathForPaste(paths[0]);
  }
  return paths.map(shellQuote).join(" ");
}

// xterm's paste() emits CSI ?2004h bracketed-paste markers when the running
// app enabled them — writing to the PTY directly would skip those, leaving
// the receiver unable to distinguish a paste from typed input.
// False while the tab has no terminal drawn to paste into.
export function pasteIntoTerminal(terminalId: string, text: string): boolean {
  const term = interactiveSessions.get(terminalId)?.term;
  term?.paste(text);
  return term !== undefined;
}

function pasteToTerminal(terminalId: string, text: string): void {
  pasteIntoTerminal(terminalId, text);
}

// Send client-local files to the Mac a peer pane runs on and paste the paths it
// wrote them to. A host on an older lpm doesn't know the upload command; its
// rejection is written into the pane rather than swallowed, so the drop doesn't
// look like it silently did nothing.
export function pastePeerUploads(terminalId: string, paths: string[]): Promise<void> {
  return uploadPeerFiles(terminalId, paths)
    .then((hostPaths) => pasteToTerminal(terminalId, formatPastedPaths(hostPaths)))
    .catch((err) => writeTerminalError(terminalId, err));
}

// A peer pane's Mac has none of these paths, so the files go over the link
// first and what gets pasted is where the host put them.
function pasteClipboardFiles(terminalId: string, paths: string[]): Promise<void> {
  if (isPeerName(terminalId)) return pastePeerUploads(terminalId, paths);
  return getTerminalRemote(terminalId).then((remote) => {
    if (remote) {
      return UploadAndQuoteForTerminal(terminalId, paths)
        .then((text) => pasteToTerminal(terminalId, text))
        .catch((err) => writeTerminalError(terminalId, err));
    }
    pasteToTerminal(terminalId, formatPastedPaths(paths));
  });
}

// Ctrl+Shift+V off macOS has no native paste behind it (WebKitGTK binds none,
// Chromium's pastes plain text only). A real paste event gets ⌘V's handling;
// failing that, read the clipboard and feed the same paths. The clipboard read
// starts right away, while the keypress still counts as a user gesture.
function pasteFromClipboard(terminalId: string): void {
  try {
    if (document.execCommand("paste")) return;
  } catch {
    // No scripted paste here — read the clipboard instead.
  }
  const readImage = isLinux ? () => readBackendImage(ReadClipboardImage) : undefined;
  void readPasteContent(ReadClipboardFiles, () => ReadClipboardText(true), undefined, readImage).then((clip) => {
    if (clip?.kind === "files") return pasteClipboardFiles(terminalId, clip.paths);
    if (clip?.kind === "image") saveImageBlob(terminalId, clip.blob, clip.mimeType);
    else if (clip) pasteToTerminal(terminalId, clip.text);
  });
}

// Subscribe a peer terminal to its host stream: the host answers with its
// scrollback as a seed, then pushes live output.
//
// `resume` is the one thing only this side can know. The peer client's applied
// offsets live in Rust and outlive this webview, so it must never guess that
// continuing from one is safe — resuming into a screen that no longer exists
// delivers just the bytes since, onto nothing. So the caller states it: true only
// when the emulator these bytes continue is the one still on screen; false for a
// blank emulator (a first open, anything after a webview reload, or a screen we
// just threw away), which needs the full reseed a non-resuming subscribe gets and
// which also clears the offset the client was holding.
//
// No-op for local terminals and in a mirror, which renders the owner's snapshot
// and never subscribes on its own.
export function attachPeerTerminal(terminalId: string, resume: boolean): void {
  if (!isPeerName(terminalId) || IS_MIRROR_WINDOW) return;
  PeerTermAttach(terminalId, resume).catch(() => {});
}

// Whether a rejected write means this terminal's pty is gone.
//
// For a local one it does: the write went to a pty this app owns. For a peer one
// it never does. The peer client rejects writes outright while the link is down
// ("peer not connected") and fails in-flight ones when it drops, none of which
// the host — the only side that can see the pty — was involved in. The host says
// a peer terminal died by sending an `exit` frame, which arrives as pty-exit like
// any other. Treating a write failure as death instead would end the session for
// the duration of a hiccup its own reconnect is about to repair, and would print
// the notice into the very screen the resume then continues from, scrolling a
// full-screen agent's output out from under its next incremental redraw.
export function writeErrorIsFatal(terminalId: string): boolean {
  return !isPeerName(terminalId);
}

// Undo a death latch this side applied without the pty ever exiting, so a pane
// that gets its retained emulator back can type into it again. A pty that really
// exited stays dead — the host said so, and nothing on this side overrules that.
export function revivePeerSession(terminalId: string): void {
  const session = interactiveSessions.get(terminalId);
  if (!session || !isPeerName(terminalId)) return;
  if (!session.sessionDead || session.exited) return;
  session.sessionDead = false;
  useEndedTerminals.getState().forget(terminalId);
  session.term.options.disableStdin = false;
  session.term.options.cursorBlink = true;
}

function writeTerminalError(terminalId: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return;
  term.write(`\r\n\x1b[31mlpm upload failed: ${msg}\x1b[0m\r\n`);
}

function createInteractiveSession(
  terminalId: string,
  cwd: string,
  relaunchNotice?: string,
): InteractiveSession {
  const host = document.createElement("div");
  host.className = "absolute inset-0 overflow-hidden";
  host.setAttribute("data-terminal-id", terminalId);
  host.setAttribute("data-file-drop-target", "");

  // fontSize, font and theme are placeholders — the React mount sets the real
  // values from props and settings before the session is ever attached.
  const hoveredLink = new HoveredLink();
  const term = new Terminal({
    fontSize: 12,
    fontFamily: TERMINAL_FONT_FAMILY,
    cursorBlink: true,
    disableStdin: false,
    theme: getTerminalTheme(),
    allowProposedApi: true,
    vtExtensions: { kittyKeyboard: true },
    // Re-synced per buffer below; true covers the normal buffer it starts on.
    mouseEventsRequireAlt: true,
    // On mac xterm word-selects under a right-click by default. That phantom
    // selection would shadow the running app's own selection in the context
    // menu, making Copy grab the word under the cursor instead of asking the
    // app for what the user highlighted.
    rightClickSelectsWord: false,
    linkHandler: hoveredLink.marked,
  });

  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new HistoryAddon());

  let search: SearchAddon | null = null;
  try {
    search = new SearchAddon();
    term.loadAddon(search);
  } catch {}
  let serialize: SerializeAddon | null = null;
  try {
    serialize = new SerializeAddon();
    term.loadAddon(serialize);
  } catch {}
  try {
    term.loadAddon(new WebLinksAddon(openTerminalLink, hoveredLink.web));
  } catch {}
  try {
    const u = new Unicode11Addon();
    term.loadAddon(u);
    term.unicode.activeVersion = "11";
  } catch {}
  restoreCarriedOutput(terminalId, term);

  // Local plain-drag selection only pays off where scrollback exists: on the
  // normal buffer a drag past the top edge scrolls through history, so plain
  // drags select locally and ⌥ hands the mouse to the app. The alternate
  // screen has no scrollback — only the app can scroll — so there plain drags
  // go to the app, whose own selection follows its scrolling past the fold
  // (Claude Code's fullscreen renderer autoscrolls a drag pinned at the top
  // row). Wheel is exempt from the gate either way.
  const syncMouseAltGate = () => {
    term.options.mouseEventsRequireAlt = term.buffer.active.type === "normal";
  };
  syncMouseAltGate();
  term.buffer.onBufferChange(syncMouseAltGate);

  // When drags reach a mouse-owning app (⌥ drag on the normal buffer, any
  // drag on the alternate screen), the app owns that selection: Claude Code
  // highlights dragged text itself and lifts it to the clipboard on Ctrl+C
  // while that selection is active (with copyOnSelect it copies at mouseup
  // instead and the Ctrl+C just clears the highlight — still consumed, never
  // an interrupt). Its kitty cmd+c binding is NOT active at the REPL (probed
  // 2.1.208), so translating ⌘C into Ctrl+C stays the only copy trigger lpm
  // can drive. Watch the outgoing SGR mouse reports for a left-button drag —
  // the gesture that gives the app a selection worth copying — so ⌘C right
  // after can be translated into the app's own copy. A motionless click
  // clears the app's selection, so it clears the marker too.
  let lastAppDragAt = 0;
  let lastUserInputAt = 0;
  let dragHasMotion = false;
  let multiClickPending = false;
  let copyChordForwarded = false;

  term.onData((data) => {
    if (replay.drops(data)) return;
    lastUserInputAt = Date.now();
    // Any typed/pasted input clears Claude Code's selection (any printable
    // key does, without being consumed), so it disarms the marker too —
    // mouse reports and focus in/out are the only traffic that doesn't.
    if (data.replace(/\x1b\[(?:<\d+;\d+;\d+[Mm]|[IO])/g, "")) {
      lastAppDragAt = 0;
      dragHasMotion = false;
      return;
    }
    if (term.modes.mouseTrackingMode === "none") return;
    for (const m of data.matchAll(/\x1b\[<(\d+);\d+;\d+([Mm])/g)) {
      const btn = Number(m[1]);
      if (btn >= 64) continue; // wheel
      if ((btn & 3) !== 0) continue; // left button only
      if (btn & 32) {
        dragHasMotion = true;
      } else if (m[2] === "m") {
        // Drags and double/triple clicks give the app a selection; a plain
        // motionless click clears one.
        lastAppDragAt = dragHasMotion || multiClickPending ? Date.now() : 0;
        dragHasMotion = false;
        multiClickPending = false;
      } else {
        dragHasMotion = false;
      }
    }
  });

  // A copy chord with no local selection belongs to the mouse-owning app:
  // right after a drag the app is holding a selection, and Claude Code copies
  // it on Ctrl+C — its only external copy trigger. One-shot so a repeat ⌘C
  // can't turn into a bare interrupt once the selection is gone.
  const findAppCopy = () =>
    lastAppDragAt !== 0 &&
    Date.now() - lastAppDragAt < APP_SELECTION_WINDOW_MS &&
    term.modes.mouseTrackingMode !== "none"
      ? appCopy(term, terminalId)
      : null;

  const canAppCopy = (): boolean => findAppCopy() !== null;

  const tryAppCopy = (): boolean => {
    const copy = findAppCopy();
    if (!copy) return false;
    lastAppDragAt = 0;
    lastUserInputAt = Date.now();
    copy(terminalId).catch(() => {});
    return true;
  };

  const handleSelectionCopyKey = selectionCopyKey(term, () => copyTerminalSelection(term, serialize));

  // Intercept Cmd+key combos before kitty keyboard protocol encodes them.
  // Without this, Cmd+V/C/etc. are sent as CSI u sequences instead of
  // triggering paste/copy/other OS-level shortcuts.
  term.attachCustomKeyEventHandler((e) => {
    numpadEnterAsEnter(e);
    if (handleSelectionCopyKey(e)) return false;
    if (handleCopyShortcut(e, term, serialize)) return false;
    if (handleSelectAllShortcut(e, term)) return false;
    if (
      handleClearShortcut(e, term, {
        onClear: () => {
          term.clear();
          interactiveSessions.get(terminalId)?.onAfterClear?.();
        },
      })
    )
      return false;
    // ⌘C with no local selection belongs to the mouse-owning app. (On macOS
    // the native Edit→Copy accelerator usually claims the chord before any
    // keydown reaches the page — the copy listener below handles that path —
    // but a keydown that does arrive gets the same treatment.)
    if (isCopyShortcut(e) && !term.hasSelection()) {
      // Keep keyup pairing consistent with what its keydown did, so kitty
      // apps that track key releases never see an orphan press or release.
      if (e.type !== "keydown") return copyChordForwarded;
      if (tryAppCopy()) {
        copyChordForwarded = false;
        e.preventDefault();
        return false;
      }
      // Off macOS the chord is Ctrl+Shift+C, which xterm would send as ^C.
      copyChordForwarded = isMac;
      if (!copyChordForwarded) e.preventDefault();
      return copyChordForwarded;
    }
    if (isPasteShortcut(e)) {
      if (e.type === "keydown") {
        e.preventDefault();
        pasteFromClipboard(terminalId);
      }
      return false;
    }
    if (handleMacLineEdit(e, term)) return false;
    return !terminalYieldsToApp(e);
  });

  // The native Edit→Copy accelerator delivers ⌘C as a copy event on the
  // focused element (no DOM keydown fires), so this listener is the primary
  // entry point for the chord: local selection wins, otherwise the app gets
  // to copy its own.
  host.addEventListener(
    "copy",
    (e) => {
      if (handleNativeCopy(e, term, serialize)) return;
      if (tryAppCopy()) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  // xterm preventDefaults mousedown (killing the browser's focus change) and
  // only focuses itself when the app owns the mouse — a plain selection drag
  // leaves focus in the composer, and the ⌘C that follows would never reach
  // this terminal. Clicking a terminal means keys belong to it. The click
  // count rides along: SGR reports can't distinguish a double-click word
  // selection from a selection-clearing single click.
  host.addEventListener("mousedown", (e) => {
    term.focus();
    if (e.button === 0) multiClickPending = e.detail >= 2;
  });

  term.open(host);

  import("@xterm/addon-webgl")
    .then(({ WebglAddon }) => {
      try {
        // WebKitGTK shows a WebGL canvas's previous frame until the next draw,
        // so a pane that stops drawing (unfocused, no cursor blink) would stay
        // one update behind; a preserved buffer is shown as drawn.
        const webgl = new WebglAddon(isLinux ? { preserveDrawingBuffer: true } : undefined);
        webgl.onContextLoss(() => webgl.dispose());
        // A GPU process restart also wipes the glyph atlas canvases every
        // terminal shares, and a restored context would re-upload them blank.
        // Capture runs before the addon rebuilds, so it redraws from a clean atlas.
        host.addEventListener("webglcontextrestored", () => webgl.clearTextureAtlas(), true);
        term.loadAddon(webgl);
      } catch {}
    })
    .catch(() => {});

  const session: InteractiveSession = {
    term,
    fit,
    search,
    serialize,
    host,
    remote: IsTerminalRemote(terminalId).catch(() => false),
    sessionDead: false,
    exited: false,
    fitted: false,
    blindOutput: false,
    presenting: false,
    lastOutputAt: 0,
    delivering: false,
    themeOverride: null,
    cwd,
    sshRoot: "",
    hoveredLink,
    pathLinkDisposable: null,
    commandLinkDisposable: null,
    osc52Disposable: null,
    commandsDisposable: null,
    mouseModesDisposable: null,
    clicksDisposable: null,
    canAppCopy,
    tryAppCopy,
    destroy: () => {},
  };

  try {
    session.pathLinkDisposable = registerPathLinkProvider(term, {
      getCwd: () => session.cwd,
      getSshRoot: () => session.sshRoot,
      ...hoveredLink.path,
    });
  } catch {}

  try {
    session.commandLinkDisposable = registerCommandLinkProvider(term, terminalId);
  } catch {}

  installLinkHoverRefresh(term, host, () => hoveredLink.current !== null);
  session.mouseModesDisposable = holdMouseModesWhileDragging(term, host);
  session.clicksDisposable = steadyClicks(term, host);
  session.commandsDisposable = followCommands(term, () => useTerminalCommands.getState().byId[terminalId]?.last);

  term.parser.registerCsiHandler({ prefix: "?", final: "h" }, (params) => {
    if (params.includes(MARKED_PASTES)) notePastesMarked(terminalId);
    if (params.includes(FOCUS_REPORTS)) void noticeProgram(terminalId, term);
    return false;
  });

  // OSC 52: programs that own their selection (Claude Code under mouse
  // reporting) copy by emitting the selected text; land it in the system
  // clipboard. Write-only — "?" queries are never answered, since responding
  // would hand the clipboard contents to the running program.
  try {
    session.osc52Disposable = term.parser.registerOscHandler(52, (data) => {
      const sep = data.indexOf(";");
      if (sep === -1) return true;
      const target = data.slice(0, sep);
      const payload = data.slice(sep + 1);
      if (target && !target.includes("c")) return true;
      if (!payload || payload === "?") return true;
      if (Date.now() - lastUserInputAt > APP_CLIPBOARD_INPUT_WINDOW_MS) return true;
      // A hidden pane can't be answering the user — drop background writes.
      if (!session.host.isConnected || session.host.offsetParent === null) return true;
      try {
        const bytes = Uint8Array.from(atob(payload), (ch) => ch.charCodeAt(0));
        const text = new TextDecoder().decode(bytes);
        if (text) writeAppClipboard(text);
      } catch {
        // Malformed base64 — ignore.
      }
      return true;
    });
  } catch {}

  ensureThemeObserver();

  let unsentAck = 0;
  // Exactly one window acks a PTY's output — two acking the same bytes would
  // desync the single shared flow-control counter. The owner acks by default;
  // when a focused, visible mirror declares itself the ack authority (because
  // the owner is hidden and its ack loop is throttled), it takes over acking the
  // terminals it renders live. Ack authority is scoped per terminal by control
  // ownership: a mirror acks only the terminals it OWNS, and the owner defers
  // only for the terminals a focused mirror owns — so terminals the mirror shows
  // behind a "take control" placeholder, other projects, and background tabs keep
  // being acked by the owner instead of starving while a mirror is focused. With
  // no mirror both flags stay false → owner acks everything, as before.
  const mirrorAcksThis = () => mirrorIsAckAuthority && isOwnedByDetachedWindow(terminalId);
  const ackData = (charCount: number) => {
    if (IS_MIRROR_WINDOW) {
      if (!mirrorAmAckAuthority || !amControlOwner(terminalId)) return;
    } else if (mirrorAcksThis()) {
      return;
    }
    unsentAck += charCount;
    while (unsentAck >= ACK_SIZE) {
      unsentAck -= ACK_SIZE;
      AckTerminalData(terminalId, ACK_SIZE).catch(() => {});
    }
  };

  // Mirror seeding state: a joining mirror renders nothing until it has a
  // scrollback snapshot from the owner (or a short fallback fires), so live
  // output doesn't paint a torn screen ahead of the snapshot. `preSeed` holds
  // live chunks until then.
  let seeded = !IS_MIRROR_WINDOW;
  const preSeed: string[] = [];
  // A mirror that goes fully hidden (window occluded/minimized) has its xterm
  // parser throttled by the OS while output keeps arriving — its write backlog
  // would grow unbounded (the owner's ack governs the PRODUCER, not the mirror).
  // So a hidden mirror drops output and re-seeds from a fresh snapshot on show.
  let droppedWhileHidden = false;
  // Characters handed to xterm that it hasn't parsed yet.
  let unparsed = 0;

  // Always write + ack in the owner, even when the pane is hidden. xterm.js
  // keeps its own bounded scrollback, so background terminals stay drained and
  // long-running processes (AI agents, scripts) never block on a full PTY
  // buffer. A mirror never acks (owner-only) and applies the seeding/memory
  // gates above before rendering.
  const writeData = (data: string, replayed = isFullReplay(data)) => {
    const screen = replayed ? replay : term;
    if (IS_MIRROR_WINDOW) {
      // Ack on receipt while we're the acker (a focused, visible mirror isn't
      // throttled, so receipt ≈ render). No-op otherwise.
      ackData(data.length);
      if (document.hidden) {
        droppedWhileHidden = true;
        return;
      }
      if (!seeded) {
        preSeed.push(data);
        return;
      }
      screen.write(data);
      return;
    }
    // Owner. A focused mirror acks the terminals it owns, so for those nothing
    // paces this window's parser, which the OS throttles while hidden. Keep
    // writing — the screen is what this window shows when it comes back — and
    // only drop once the backlog passes the cap, resetting on show rather than
    // queueing a flood without bound. Every other terminal is still acked here,
    // which already bounds it.
    if (
      mirrorAcksThis() &&
      document.hidden &&
      (droppedWhileHidden || unparsed + data.length > HIDDEN_BACKLOG_CAP)
    ) {
      droppedWhileHidden = true;
      return;
    }
    // Drawn at a width nothing chose (see repairBlindScreen). Recorded rather
    // than measured: this runs per chunk, and asking the DOM would cost a forced
    // layout on every one.
    if (!session.fitted) session.blindOutput = true;
    unparsed += data.length;
    screen.write(data, () => {
      unparsed -= data.length;
      ackData(data.length);
    });
  };

  const markDead = (msg: string, ansiColor: string) => {
    if (session.sessionDead) return;
    session.sessionDead = true;
    noteAgentGone(terminalId);
    term.options.disableStdin = true;
    term.options.cursorBlink = false;
    term.write(`\r\n\x1b[${ansiColor}m${msg}\x1b[0m\r\n`);
  };

  const handleWriteError = () => {
    if (!writeErrorIsFatal(terminalId)) return;
    markDead("[Session disconnected]", "91");
    useEndedTerminals.getState().mark(terminalId, null);
  };
  session.handleWriteError = handleWriteError;

  const send = (data: string) => void sendTerminalInput(terminalId, data).catch(handleWriteError);
  const replay = replayAnswers(term, send);
  term.onData((data) => {
    if (!replay.drops(data)) send(data);
  });

  term.onBinary((data) => {
    sendTerminalInput(terminalId, data).catch(handleWriteError);
  });

  // The owner's host isn't in the DOM yet at session-create and may be mounted
  // hidden (a detached project kept alive in the main window but not selected).
  // A hidden host fits to a bogus 80x24 that would then drive the shared PTY, so
  // the owner only drives geometry while it's actually laid out.
  const isLaidOut = () =>
    session.host.isConnected &&
    session.host.offsetParent !== null &&
    session.host.clientWidth > 0;

  // This window drives the shared PTY size only while it OWNS this terminal
  // (control ownership, tracked in Rust) and is actually laid out. Exactly one
  // surface owns a terminal at a time, so the two windows (and any phone) can't
  // fight over one PTY's geometry, and a non-owner never resizes it out from
  // under the owner. Replaces the previous focus-follows heuristic.
  const amOwner = () => amControlOwner(terminalId) && isLaidOut();

  // One PTY has one geometry: the owner is the sole caller of ResizeTerminal and
  // publishes the result so the mirror renders at the same cols/rows instead of
  // mis-wrapping the shared stream. Always paired, so callers can't desync them.
  const driveOwnerSize = (cols: number, rows: number) => {
    ResizeTerminal(terminalId, cols, rows).catch(() => {});
    broadcastMirrorSize(terminalId, { cols, rows });
  };

  // The PTY owner (main) re-asserts the current size when it (re)gains control —
  // fit() alone won't, since an already-fitted xterm emits no onResize. A mirror
  // owner instead republishes its desired size through reconcileGeometry.
  session.reassertSize = () => {
    if (!IS_MIRROR_WINDOW && amOwner()) {
      driveOwnerSize(term.cols, term.rows);
    }
  };

  session.resizeCovered = ({ cols, rows }) => {
    if (IS_MIRROR_WINDOW) return broadcastMirrorDesired(terminalId, { cols, rows });
    try {
      term.resize(cols, rows);
    } catch {}
    driveOwnerSize(cols, rows);
  };

  // Drive the PTY (and mirror) from a local fit only when this window holds size
  // authority. Without the focus gate an unfocused owner's ResizeObserver — e.g.
  // triggered by the mirror re-laying-out the owner's panes after a forwarded
  // divider drag — would refit to the MAIN window's container and clobber the
  // focused mirror's geometry ~350ms later.
  term.onResize(({ cols, rows }) => {
    if (IS_MIRROR_WINDOW) return;
    if (!amOwner()) return;
    driveOwnerSize(cols, rows);
  });

  term.onScroll(() => {
    session.onScrollState?.(isAtBottom(term));
  });

  // Output is parsed after it arrives, sometimes a frame or more later, so the
  // stamp moves again once it's on screen: a reader that looked in between
  // reads again. Strictly later, for a clock that may not have ticked since.
  term.onWriteParsed(() => {
    session.lastOutputAt = Math.max(performance.now(), session.lastOutputAt + 0.001);
    notifyPaneOutput(terminalId);
  });

  if (!IS_MIRROR_WINDOW && amOwner()) {
    driveOwnerSize(term.cols, term.rows);
  }

  // Attached to term.textarea — that's where xterm.js focuses and receives paste events.
  const handlePaste = (e: ClipboardEvent) => {
    if (!e.clipboardData) return;

    const hasFiles =
      e.clipboardData.types.includes("Files") ||
      e.clipboardData.files.length > 0;

    if (hasFiles) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const textFallback = e.clipboardData.getData("text/plain");
      // Capture synchronously — clipboardData.items is invalidated after
      // the handler returns. Used as a fallback because WebKit often omits
      // the image MIME on file-URL pastes.
      const imageData = extractImageBlob(e.clipboardData.items);
      const fallback = () => {
        if (imageData) saveImageBlob(terminalId, imageData.blob, imageData.mimeType);
        else if (textFallback) pasteToTerminal(terminalId, textFallback);
      };
      ReadClipboardFiles()
        .then((paths) => {
          if (paths && paths.length > 0) return pasteClipboardFiles(terminalId, paths);
          fallback();
        })
        .catch(fallback);
      return;
    }

    const imgData = extractImageBlob(e.clipboardData.items);
    if (imgData) {
      e.preventDefault();
      e.stopImmediatePropagation();
      saveImageBlob(terminalId, imgData.blob, imgData.mimeType);
      return;
    }
    // No files or images — let the event propagate so xterm.js handles text paste
  };
  const textarea = term.textarea;
  textarea?.addEventListener("paste", handlePaste, true);

  const placeNotice = relaunchNoticePlacer(relaunchNotice);
  let heardOutput = false;
  const hearStorage = hearStorageFull(terminalId);
  const writeOutput = (data: string, replayed = isFullReplay(data)) => {
    heardOutput = true;
    session.lastOutputAt = performance.now();
    hearStorage(data);
    const placed = placeNotice(data, session.fitted);
    if (!placed) {
      writeData(data, replayed);
      return;
    }
    writeData(placed.before, replayed);
    term.write(placed.notice);
    writeData(placed.after, replayed);
  };
  // A mirror starts from its owner's screen instead.
  const hearing = IS_MIRROR_WINDOW ? null : hearTerminal(terminalId, writeOutput);
  const cleanupOutput = IS_MIRROR_WINDOW ? EventsOn("pty-output-" + terminalId, writeOutput) : null;

  // Sent just ahead of the exit for a peer terminal the host no longer has, so the
  // pane says why instead of reporting an exit code nothing actually returned.
  const cleanupGone = EventsOn("pty-gone-" + terminalId, () => {
    markDead("[This session is no longer running on the other machine]", "90");
    useEndedTerminals.getState().mark(terminalId, null);
  });

  const cleanupSize = followPtySize(term, terminalId, amOwner);

  const cleanupExit = onTerminalExit(
    terminalId,
    (exitCode, missed) => {
      // A mirror's snapshot of its owner's screen shows it already.
      if (missed !== undefined && IS_MIRROR_WINDOW) return;
      hearing?.release();
      session.exited = true;
      if (missed && !heardOutput) writeData(missed);
      // A remote terminal's SSH transport dropping exits 255; useTerminals then
      // auto-respawns the pane, so surface the recovery instead of a raw code.
      if (exitCode === SSH_TRANSPORT_EXIT_CODE) {
        session.remote.then((remote) => {
          markDead(
            remote
              ? "[Connection lost — reconnecting…]"
              : `[Process exited with code ${exitCode}]`,
            "90",
          );
          if (!remote) useEndedTerminals.getState().mark(terminalId, exitCode);
        });
      } else {
        markDead(`[Process exited with code ${exitCode}]`, "90");
        useEndedTerminals.getState().mark(terminalId, exitCode);
      }
      session.onExit?.(exitCode);
    },
  );

  // Cross-window mirroring wiring.
  //
  // Focusing a window makes it OWN what it's actively showing: this one listener
  // both takes control of the laid-out terminal (so the active window is where it
  // renders live) and reconciles its geometry, for whichever role this window is.
  // Both no-op for panes that aren't laid out (hidden tabs / kept-mounted detached
  // projects), so a focus event only affects the terminals the user can see.
  const onWinFocus = () => {
    claimIfActive(session, terminalId);
    reconcileGeometry(session, terminalId);
  };
  window.addEventListener("focus", onWinFocus);

  let cleanupMirror: (() => void) | null = null;
  if (IS_MIRROR_WINDOW) {
    // Render the owner's authoritative geometry (the mirror never fits its own
    // container — that would mis-wrap the shared stream).
    const applySize = (cols: number, rows: number) => {
      if (!cols || !rows) return;
      try {
        term.resize(cols, rows);
      } catch {}
    };
    const offSize = onMirrorSize(terminalId, ({ cols, rows }) => applySize(cols, rows));

    // Whether the current seed came from a real owner snapshot (vs. the timeout
    // fallback). A fallback seed is provisional — a snapshot arriving later
    // corrects it.
    let seededFromSnapshot = false;

    let snapTimer: ReturnType<typeof setInterval> | null = null;
    const stopSnapTimer = () => {
      if (snapTimer) {
        clearInterval(snapTimer);
        snapTimer = null;
      }
    };
    // Apply the owner's serialized screen as the seed, then release buffered
    // live output. Discard the pre-seed buffer on a real snapshot: it already
    // reflects everything up to the owner's serialize point, so replaying would
    // duplicate scrollback; the sub-frame gap self-heals on the next output.
    const finishSeed = (snapData?: string) => {
      if (seeded) return;
      seeded = true;
      seededFromSnapshot = !!snapData;
      // Always reset first: on a snapshot we replace the screen; on the fallback
      // we must NOT stack post-show output onto the stale pre-hidden screen
      // (the hidden-period output was dropped, so the two don't join cleanly).
      try {
        term.reset();
      } catch {}
      if (snapData) {
        try {
          term.write(snapData);
        } catch {}
      } else {
        for (const d of preSeed) {
          try {
            term.write(d);
          } catch {}
        }
      }
      preSeed.length = 0;
    };
    // Self-heal like the tree channel: keep asking for the owner's snapshot. A
    // bounded wait renders the live buffer so a silent owner never leaves a
    // blank pane (a provisional fallback seed), but we keep asking a few more
    // times afterward so a late snapshot can still replace that provisional
    // screen — then give up.
    const startSeeding = () => {
      seeded = false;
      seededFromSnapshot = false;
      preSeed.length = 0;
      stopSnapTimer();
      requestMirrorSnapshot(terminalId);
      let tries = 0;
      snapTimer = setInterval(() => {
        tries += 1;
        if (tries === 4) finishSeed(); // provisional fallback
        // Keep asking briefly after the fallback so a late snapshot can still
        // replace the provisional screen, then give up (a silent owner never
        // replies — no point re-serializing its scrollback indefinitely).
        if (tries >= 6) {
          stopSnapTimer();
          return;
        }
        requestMirrorSnapshot(terminalId);
      }, 400);
    };
    const offSnap = onMirrorSnapshot(terminalId, ({ data, cols, rows }) => {
      applySize(cols, rows);
      if (!seeded) {
        finishSeed(data);
      } else if (!seededFromSnapshot && data) {
        // A snapshot that lands after we already fell back to the live buffer:
        // re-run the seed to replace the provisional fallback screen with the
        // owner's authoritative one. Once seeded FROM a snapshot there's nothing
        // to fix. preSeed is already empty here, so this only resets + writes.
        seeded = false;
        finishSeed(data);
      }
      if (seededFromSnapshot) stopSnapTimer();
    });

    startSeeding();

    // Re-seed from the current screen when the window is shown after dropping
    // output while hidden (see writeData's memory bound).
    const onVis = () => {
      if (!document.hidden && droppedWhileHidden) {
        droppedWhileHidden = false;
        startSeeding();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    cleanupMirror = () => {
      offSize();
      offSnap();
      stopSnapTimer();
      document.removeEventListener("visibilitychange", onVis);
    };
  } else {
    // Owner: seed a joining mirror's screen, and honor the mirror's DESIRED
    // geometry whenever this window isn't the active one (unfocused or pane
    // hidden) — size authority follows focus. Resize our own xterm to match so
    // this view letterboxes instead of mis-wrapping while the mirror drives.
    const offSnapReq = onMirrorSnapshotRequest(terminalId, () => {
      // Drain xterm's async write queue before serializing, so the snapshot
      // reflects every byte the owner has received — not just its parsed buffer.
      // Under heavy streaming to a throttled owner the unparsed backlog can
      // approach the flow-control window (~100KB); serializing without draining
      // would silently drop it from the mirror's seed.
      term.write("", () => {
        const { cols, rows } = term;
        replyMirrorSnapshot(terminalId, outputOf({ term, serialize }) ?? { data: "", cols, rows });
      });
    });
    const offDesired = onMirrorDesired(terminalId, ({ cols, rows }) => {
      if (!cols || !rows) return;
      if (amOwner()) return;
      try {
        term.resize(cols, rows);
      } catch {}
      driveOwnerSize(cols, rows);
    });
    // When this owner was hidden and dropped output (mirror held ack authority),
    // its buffer has a gap; on show, reset and let the live stream repaint rather
    // than render a torn screen. Mirrors the mirror's drop-and-reseed tradeoff.
    const onOwnerVis = () => {
      if (!document.hidden && droppedWhileHidden) {
        droppedWhileHidden = false;
        try {
          term.reset();
        } catch {}
        // The screen the peer stream was continuing is gone with the reset, so
        // it has to start over rather than resume.
        attachPeerTerminal(terminalId, false);
      }
    };
    document.addEventListener("visibilitychange", onOwnerVis);
    cleanupMirror = () => {
      offSnapReq();
      offDesired();
      document.removeEventListener("visibilitychange", onOwnerVis);
    };
  }

  session.destroy = () => {
    textarea?.removeEventListener("paste", handlePaste, true);
    if (typeof cleanupOutput === "function") cleanupOutput();
    hearing?.stop();
    cleanupExit();
    if (typeof cleanupGone === "function") cleanupGone();
    if (typeof cleanupSize === "function") cleanupSize();
    window.removeEventListener("focus", onWinFocus);
    cleanupMirror?.();
  };

  return session;
}

// `reused` is what tells a peer terminal's subscribe whether it may resume: a
// reused session still holds the screen its stream left off on, a fresh one is
// blank.
//
// A relaunch notice means the pty behind this id was only just started, so a
// session already cached under it belongs to an earlier terminal that had the same
// id, and showing it would put a dead screen over the live one.
function getOrCreateInteractiveSession(
  terminalId: string,
  cwd: string,
): { session: InteractiveSession; reused: boolean } {
  const notice = takeRelaunchNotice(terminalId);
  const existing = interactiveSessions.get(terminalId);
  if (existing && notice === undefined) {
    existing.cwd = cwd;
    return { session: existing, reused: true };
  }
  if (existing) disposeInteractivePaneSession(terminalId);
  const session = createInteractiveSession(terminalId, cwd, notice);
  interactiveSessions.set(terminalId, session);
  learnShellPrompt(terminalId, session.term);
  return { session, reused: false };
}

// Take control of a terminal this window is actively showing while it's focused
// — "the active window owns what it shows." Gated on `presenting` (this is the
// active tab), NOT on layout: a not-yet-controlled view sits display:none behind
// the placeholder, so `offsetParent` would be null there and focusing it — the
// whole point — could never claim. No-op when it's a background tab, the window
// isn't focused, or this window already owns it (so re-focusing doesn't re-claim).
//
// A peer terminal is claimed on every focus: a host from before the `owner`
// frame never says it handed the terminal to one of its own windows, and a
// repeat claim is a no-op there. The claim also takes back the size the host may
// have set.
function claimIfActive(session: InteractiveSession, terminalId: string): void {
  if (!session.presenting) return;
  if (!document.hasFocus()) return;
  if (openedByOtherMacJustNow(terminalId)) return;
  const peer = isPeerName(terminalId);
  if (!peer && amControlOwner(terminalId)) return;
  adoptControlOwner(terminalId, TerminalClaimControl(terminalId, REALM.kind, REALM.id, REALM.label))
    .then(() => {
      if (peer) session.reassertSize?.();
    })
    .catch(() => {});
}

// Re-sync a session's geometry after a trigger that isn't a container resize
// (becoming visible, or an ownership change): fit + re-assert size, since an
// already-fitted xterm emits no onResize on its own.
function resync(session: InteractiveSession, terminalId: string): void {
  reconcileGeometry(session, terminalId);
  session.reassertSize?.();
}

// Start over a screen that was drawn before this pane had ever been measured.
//
// A tab that was in the background when its pane mounted has no layout, so its
// emulator sat at xterm's default 80x24 while the pty it renders kept whatever
// geometry the last viewer gave it — a peer pty lives on the other machine and
// outlives this app, so after a restart that is the previous session's
// full-width screen. Everything applied meanwhile, the subscribe's replay above
// all, was wrapped to the wrong width, and the fit that finally runs can't undo
// it: the size it drives is one the pty already has, so no SIGWINCH reaches the
// program and it never repaints. (Hence resizing the window is what "fixes"
// such a tab: only a size the pty does NOT already have makes it redraw.)
//
// A non-resuming subscribe replays the host's ring onto the now-fitted emulator
// instead, and the host nudges the program into a repaint. The emulator isn't
// cleared first: that seed arrives prefixed with a reset which wipes screen and
// scrollback, and until it does a stale screen beats a blank one — the peer may
// be unreachable, in which case the repair waits for the reconnect (the
// subscribe drops its offset either way, so what comes back is a full replay).
//
// The price is history: the replay is the ring, not this pane's scrollback, and
// it lands at the size the pane fits to rather than the one its bytes were
// written at — so only the repaint that follows is exact.
//
// Only a peer terminal can be left this way: pty.rs opens a local one at exactly
// the 80x24 a blind emulator renders at.
export function repairBlindScreen(session: InteractiveSession, terminalId: string): void {
  if (!session.blindOutput || !isPeerName(terminalId)) return;
  attachPeerTerminal(terminalId, false);
}

// React to a geometry trigger (mount, container resize, font change, becoming
// visible or focused): the owner fits its xterm to its container and drives the
// shared PTY size, while a mirror never fits (that would mis-wrap the shared
// stream) and instead publishes the size its container could hold. Only the
// control owner drives/proposes size, so an unfocused/non-owning window can never
// fight the active one over the one PTY's geometry.
function reconcileGeometry(session: InteractiveSession, terminalId: string): void {
  // A pane with no layout (hidden tab / a detached project kept mounted but
  // unselected in the main window) has nothing to reconcile — skip before any
  // fit/measure so a window-focus event doesn't fan out to every hidden pane.
  if (session.host.offsetParent === null) return;
  if (IS_MIRROR_WINDOW) {
    // A mirror publishes the size its container wants only while it OWNS the
    // terminal; the PTY owner (main) applies it via ResizeTerminal. A non-owning
    // mirror renders behind a placeholder, so it never proposes a size.
    if (!amControlOwner(terminalId)) return;
    const dims = session.fit.proposeDimensions();
    if (dims && dims.cols && dims.rows) {
      broadcastMirrorDesired(terminalId, { cols: dims.cols, rows: dims.rows });
    }
    return;
  }
  if (!canFitHost(session.host)) return;
  const firstFit = !session.fitted;
  try {
    session.fit.fit();
    session.fitted = true;
  } catch {
    return;
  }
  // The one moment a screen drawn blind can be rebuilt at a size that means
  // something. Every geometry trigger lands here, so whichever one first gives
  // this pane a layout repairs it.
  if (firstFit) repairBlindScreen(session, terminalId);
}

// The owner focuses its terminal on mount/visible unless the composer already
// holds focus; a mirror never auto-focuses (it can't see the owner window's
// focus, so grabbing it would steal OS focus from the main window mid-action),
// and neither does a side-by-side column the user isn't working in.
function shouldAutoFocus(host: Element): boolean {
  return (
    !IS_MIRROR_WINDOW &&
    !inPassiveColumn(host) &&
    !document.activeElement?.closest("[data-terminal-composer]")
  );
}

export function InteractivePane({
  terminalId,
  visible = true,
  covered = false,
  fontSize = 12,
  onScrollStateChange,
  themeOverride,
  onExit,
  cwd = "",
  sshRoot = "",
  pages = OUTSIDE_ONLY,
  finding = false,
  ref,
}: InteractivePaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<InteractiveSession | null>(null);
  const filterRef = useRef<FilterMirror | null>(null);
  const { fontFamily, lineHeight } = useTerminalFont();
  const fontSizeRef = useRef(fontSize);
  const fontFamilyRef = useRef(fontFamily);
  const lineHeightRef = useRef(lineHeight);
  const scrollCallbackRef = useRef(onScrollStateChange);
  const themeOverrideRef = useRef(themeOverride);
  const onExitRef = useRef(onExit);
  const [menu, setMenu] = useState<{ x: number; y: number; link: OutputLink | null } | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const atBottomRef = useRef(true);
  fontSizeRef.current = fontSize;
  fontFamilyRef.current = fontFamily;
  lineHeightRef.current = lineHeight;
  scrollCallbackRef.current = onScrollStateChange;
  themeOverrideRef.current = themeOverride;
  onExitRef.current = onExit;

  // Clear the buffer and refresh any live filter overlay so both empty at once.
  const clearConsole = () => {
    sessionRef.current?.term.clear();
    filterRef.current?.refresh();
  };

  // onScroll fires per scrolled line while output streams, so re-render only
  // when the scroll position actually crosses the bottom.
  const updateAtBottom = (bottom: boolean) => {
    if (atBottomRef.current === bottom) return;
    atBottomRef.current = bottom;
    setAtBottom(bottom);
  };

  const above = useCommandAbove(sessionRef.current?.term, terminalId, visible && !covered && !atBottom && !finding);

  const scrollToCommand = () => {
    const term = sessionRef.current?.term;
    const at = term && commandAbove(term);
    if (at) term.scrollToLine(at.line);
  };

  const scrollToBottom = () => {
    const session = sessionRef.current;
    if (!session) return;
    session.term.scrollToBottom();
    updateAtBottom(true);
    scrollCallbackRef.current?.(true);
  };

  useImperativeHandle(ref, () => ({
    clear() {
      clearConsole();
    },
    find(query: string, direction: FindDirection, options: FindOptions) {
      return runFind(sessionRef.current, query, direction, options);
    },
    watchFind(onResults: (results: FindResults) => void) {
      return watchFindResults(sessionRef.current, onResults);
    },
    clearSearch() {
      clearFind(sessionRef.current);
    },
    setFilter(query: string | null, onCount?: (count: number) => void) {
      const session = sessionRef.current;
      const el = containerRef.current;
      if (!session || !el) return;
      applyFilterQuery(
        filterRef,
        el,
        session,
        () => themeOverrideRef.current ?? getTerminalTheme(el),
        () => fontSizeRef.current,
        () => ({
          fontFamily: fontFamilyRef.current,
          lineHeight: lineHeightRef.current,
        }),
        query,
        onCount,
      );
    },
    findTarget: () => sessionRef.current,
    scrollToBottom,
    focus() {
      sessionRef.current?.term.focus();
    },
    submitInput(input: string | string[], now?: boolean) {
      const session = sessionRef.current;
      return session ? deliverInput(session, terminalId, input, now) : false;
    },
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    initFileDrop();

    const { session, reused } = getOrCreateInteractiveSession(terminalId, cwd);
    session.sshRoot = sshRoot;
    // A pane is showing this session again, so any retention held over a peer
    // drop is done: the stream it resumed into is back on screen. The link that
    // dropped may have failed a write on the way out, so the session also gets
    // its input back unless the host reported the pty gone.
    reclaimPeerSession(terminalId);
    revivePeerSession(terminalId);
    // The only place a peer terminal is subscribed, and every mount does it —
    // not just the one that built the emulator. A peer client rebuilt underneath
    // us (reconnect, disable/enable, host uninstall) starts with nothing
    // attached, and a remounting pane reuses its cached session, so without this
    // the pane keeps showing its frozen pre-drop screen while input still reaches
    // the host. The session exists by now, so its output listener is registered
    // and the seed can't arrive with nothing listening. A redundant subscribe on
    // a connection that already has one costs a single empty non-resetting seed.
    attachPeerTerminal(terminalId, reused);
    sessionRef.current = session;

    session.term.options.fontSize = fontSize;
    session.term.options.fontFamily = fontFamilyRef.current;
    session.term.options.lineHeight = lineHeightRef.current;
    session.term.options.theme =
      themeOverrideRef.current ?? getTerminalTheme(el);
    session.themeOverride = themeOverrideRef.current ?? null;
    session.onScrollState = (bottom) => {
      updateAtBottom(bottom);
      scrollCallbackRef.current?.(bottom);
    };
    updateAtBottom(isAtBottom(session.term));
    session.onAfterClear = () => filterRef.current?.refresh();
    session.onExit = (code) => onExitRef.current?.(code);

    el.appendChild(session.host);

    // A mirror renders at the owner's cols/rows (see the mirror-size handler),
    // so it never fits to its own container — fitting would resize the term
    // away from the owner's geometry and mis-wrap the shared stream. Instead it
    // publishes its container's DESIRED size, which the owner honors while the
    // owner's own pane is hidden.
    reconcileGeometry(session, terminalId);

    // Resize observer — debounced at 200ms to avoid garbled redraws during
    // the sidebar's CSS transition (transition-[width] duration-200)
    let resizeTimer = 0;
    const ro = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = 0;
        reconcileGeometry(session, terminalId);
      }, 200);
    });
    ro.observe(session.host);

    // A new terminal's composer claims focus in its mount layout-effect, which
    // runs before this passive effect; don't yank focus back to the terminal
    // when the open terminal-input already holds it.
    if (shouldAutoFocus(session.host)) {
      session.term.focus();
    }

    return () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      ro.disconnect();
      session.onScrollState = undefined;
      session.onExit = undefined;
      session.onAfterClear = undefined;
      filterRef.current?.dispose();
      filterRef.current = null;
      if (session.host.parentNode) {
        session.host.parentNode.removeChild(session.host);
      }
      sessionRef.current = null;
      setMenu(null);
    };
  }, [terminalId]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.themeOverride = themeOverride ?? null;
    const theme = themeOverride ?? getTerminalTheme(containerRef.current);
    session.term.options.theme = theme;
    filterRef.current?.setTheme(theme);
  }, [themeOverride]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.term.options.fontSize = fontSize;
    filterRef.current?.setFontSize(fontSize);
    reconcileGeometry(session, terminalId);
  }, [fontSize]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.term.options.fontFamily = fontFamily;
    session.term.options.lineHeight = lineHeight;
    filterRef.current?.setFont(fontFamily, lineHeight);
    reconcileGeometry(session, terminalId);
  }, [fontFamily, lineHeight]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.cwd = cwd;
    session.sshRoot = sshRoot;
  }, [cwd, sshRoot]);

  useEffect(() => {
    if (!visible) {
      filterRef.current?.setQuery(null);
      return;
    }
    if (covered) return;
    const session = sessionRef.current;
    if (!session) return;
    const term = session.term;
    requestAnimationFrame(() => {
      resync(session, terminalId);
      try {
        term.refresh(0, term.rows - 1);
      } catch {}
      // Don't yank focus out of an open terminal-input composer that just
      // claimed it on a tab switch (it focuses synchronously, before this rAF).
      if (shouldAutoFocus(session.host)) {
        term.focus();
      }
    });
  }, [visible, covered]);

  useEffect(() => {
    if (!visible || !covered) return;
    let on = true;
    const size = async () => {
      const session = sessionRef.current;
      if (!session || session.sessionDead || !coveredSize(session.term)) return;
      if (await shownElsewhere(terminalId).catch(() => true)) return;
      const wanted = on && !session.sessionDead ? coveredSize(session.term) : null;
      if (wanted) session.resizeCovered?.(wanted);
    };
    void size();
    const off = onControlChange((id) => {
      if (id === terminalId) void size();
    });
    return () => {
      on = false;
      off();
    };
  }, [terminalId, visible, covered]);

  // Presence + focus-follows control: while its pane is the visible active tab,
  // this window shows the terminal. If the window is focused it OWNS it (claim →
  // the other surface flips to its "take control" placeholder); if not, it just
  // presents as a candidate owner. Claim also registers the presenter, so it
  // subsumes present. Later window-focus events re-claim via `onWinFocus`.
  // Unpresenting on hide/unmount transfers ownership to a remaining presenter
  // instead of stranding it on a window that no longer shows the terminal. A pane
  // covered by its chat draws nothing, so it leaves control to whoever shows it.
  useEffect(() => {
    if (!visible || covered) return;
    const session = sessionRef.current;
    if (session) session.presenting = true;
    const call =
      document.hasFocus() && !openedByOtherMacJustNow(terminalId)
        ? TerminalClaimControl(terminalId, REALM.kind, REALM.id, REALM.label)
        : TerminalPresentControl(terminalId, REALM.kind, REALM.id, REALM.label);
    adoptControlOwner(terminalId, call).catch(() => {});
    return () => {
      if (session) session.presenting = false;
      TerminalUnpresentControl(terminalId, REALM.kind, REALM.id).catch(() => {});
    };
  }, [terminalId, visible, covered]);

  // When this terminal's owner changes (we took control, another surface did, or
  // the previous owner left), re-fit + re-drive geometry so a newly-owning window
  // sizes the PTY to its own container immediately.
  useEffect(() => {
    return onControlChange((id) => {
      if (id !== terminalId) return;
      const session = sessionRef.current;
      if (session) resync(session, terminalId);
    });
  }, [terminalId]);

  // The listener above can't fix the geometry of a terminal handed BACK to this
  // window — it fires before the commit that reveals the pane, so there's nothing
  // to measure yet. This runs after the reveal instead.
  useControlRevealResync(terminalId, visible, () => {
    const session = sessionRef.current;
    if (session) resync(session, terminalId);
  });

  const quoteTo = menu ? terminalTarget(terminalId) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        ref={containerRef}
        onContextMenu={(e) => {
          if (!sessionRef.current) return;
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY, link: sessionRef.current.hoveredLink.current });
        }}
        className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
      >
        {above && <CommandStrip above={above} onGo={scrollToCommand} />}
        {!atBottom && (
          <button
            aria-label="Scroll to bottom"
            onClick={scrollToBottom}
            className="absolute bottom-3 right-3 z-10 flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--terminal-header)] p-1.5 text-[var(--terminal-header-text)] shadow-md transition-colors hover:text-[var(--terminal-tab-active)]"
          >
            <ArrowDownIcon />
          </button>
        )}
      </div>
      {menu && sessionRef.current && (
        <ConsoleContextMenu
          x={menu.x}
          y={menu.y}
          term={sessionRef.current.term}
          serialize={sessionRef.current.serialize}
          canPaste
          filter={filterRef.current}
          appCopyAvailable={sessionRef.current.canAppCopy()}
          onAppCopy={() => sessionRef.current?.tryAppCopy()}
          onClear={clearConsole}
          lastCommand={lastCommandOutput(sessionRef.current.term, 1)?.command}
          onQuote={quoteTo ? (term) => quoteSelectionInPrompt(term, quoteTo) : undefined}
          onPaste={() => {
            navigator.clipboard
              .readText()
              .then((text) => {
                if (text) sessionRef.current?.term.paste(text);
              })
              .catch(() => {});
          }}
          link={
            menu.link && {
              link: menu.link,
              cwd: sessionRef.current.cwd,
              sshRoot: sessionRef.current.sshRoot,
              pages,
            }
          }
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
