import { START_STOP_CHORD } from "./headerRun";
import { chordLabel, type Chord } from "./keys";
import { revealLabel } from "./machineWords";
import { isMac } from "./platform";
import { enterHint, primaryHint } from "./shortcutHints";
import { PAUSE_CHORD, STOP_CHORD } from "./tts/readChord";

export interface BuiltinShortcut {
  id: string;
  label: string;
  description: string;
  keys: string;
}

export interface BuiltinShortcutGroup {
  id: string;
  title: string;
  shortcuts: BuiltinShortcut[];
  // Read-aloud keys exist only while the experimental voice is turned on.
  tts?: boolean;
}

const cmd = (key: string, mods: Omit<Chord, "key"> = {}) => chordLabel({ key, meta: true, ...mods });

// Every fixed shortcut, as the handlers that own them match it (App.tsx,
// CommandPaletteHost.tsx, useShortcutsPageKey.ts, useStartStopKey.ts, TerminalView.tsx, useDetailView.ts,
// useFilesChords.ts, TerminalComposer.tsx, useTTSHotkeys.ts, useChatFolds.ts,
// useTabSwitcher.ts). Settings ›
// Shortcuts lists them under the ones you can change; reservedShortcuts()
// keeps a recorded shortcut off all of them.
export const BUILTIN_SHORTCUT_GROUPS: BuiltinShortcutGroup[] = [
  {
    id: "projects",
    title: "Projects",
    shortcuts: [
      { id: "shortcuts", label: "Show the shortcuts", description: "Opens this page. Press again to go back", keys: cmd("/") },
      { id: "palette", label: "Find anything", description: "Projects, tabs, services, actions, skills, to-dos, settings and chats", keys: cmd("k") },
      { id: "jump-project", label: "Jump to a project", description: "The first nine in the sidebar, in order", keys: `${cmd("1")} – ${cmd("9")}` },
      { id: "start-stop", label: "Start or stop the project", description: "What the header's button does, from a terminal too", keys: chordLabel(START_STOP_CHORD) },
      { id: "sidebar", label: "Show or hide the sidebar", description: "Gives the terminals the whole window", keys: cmd("b") },
      { id: "board", label: "Show or hide the board", description: "Every agent at work as a card. Esc goes back too", keys: cmd("b", { shift: true }) },
      { id: "config", label: "Edit the project's config", description: "Press again to go back to its terminals", keys: cmd("e") },
      { id: "ports", label: "Every listening port", description: "Press again to go back to your projects", keys: cmd("y") },
    ],
  },
  {
    id: "tabs",
    title: "Tabs and panes",
    shortcuts: [
      {
        id: "recent-tab",
        label: "Switch to a recent tab",
        description: `In any project. Hold ${isMac ? "⌃" : "Ctrl"} and press Tab again to go further back`,
        keys: isMac ? "⌃Tab" : "Ctrl+Tab",
      },
      { id: "new-tab", label: "New terminal tab", description: "Opens in the focused pane", keys: cmd("t") },
      { id: "close-tab", label: "Close tab", description: "Asks first while its agent works. A pinned tab stays open", keys: cmd("w") },
      { id: "archive-agent", label: "Archive the agent on screen", description: "Takes its sidebar row away, the tab stays open", keys: cmd("a", { shift: true }) },
      { id: "agent-view", label: "Terminal or chat", description: "Shows a Claude Code, Codex or OpenCode tab as a chat, or back as its terminal", keys: cmd("y", { shift: true }) },
      { id: "collapse-chat", label: "Collapse the chat", description: "Shuts every step, agent and file you opened in the chat", keys: cmd("x", { alt: true }) },
      { id: "mini-view", label: "Keep the tab in a mini view", description: "It shows in the corner while you work elsewhere. Press again to take it out", keys: cmd("k", { alt: true }) },
      { id: "split-right", label: "Split sideways", description: "A new pane to the right", keys: cmd("d") },
      { id: "split-down", label: "Split stacked", description: "A new pane below", keys: cmd("d", { shift: true }) },
      { id: "search", label: "Search the output", description: `${enterHint()} for the next match, ${enterHint({ shift: true })} for the previous. In Notes, it searches your notes`, keys: cmd("f") },
      { id: "zoom", label: "Bigger or smaller text", description: `In the terminal or the chat. ${cmd("0")} goes back to the usual size`, keys: `${cmd("+")}  ${isMac ? "⌘−" : "Ctrl+-"}` },
      { id: "skills", label: "Agent setup", description: "Opens or closes the tab", keys: cmd("k", { shift: true }) },
      { id: "memory", label: "Memory", description: "Opens or closes the tab", keys: cmd("m", { shift: true }) },
      { id: "notes", label: "Notes", description: "Opens or closes the tab", keys: cmd("n", { shift: true }) },
      { id: "automations", label: "Automations", description: "Opens or closes the tab", keys: cmd("j", { shift: true }) },
      { id: "commands", label: "Skills", description: "Opens or closes the tab", keys: cmd("o", { shift: true }) },
    ],
  },
  {
    id: "files",
    title: "Files and changes",
    shortcuts: [
      { id: "review", label: "Review every change", description: "All uncommitted changes as one diff", keys: cmd("r", { shift: true }) },
      { id: "files", label: "Browse project files", description: "Opens or closes the Files tab", keys: cmd("e", { shift: true }) },
      { id: "go-to-file", label: "Jump to a file by name", description: "Opens the Files tab with its filter ready", keys: cmd("p") },
      { id: "search-files", label: "Search in files", description: "Every occurrence in the project, in the Files tab", keys: cmd("f", { shift: true }) },
      { id: "save", label: "Save the file", description: "In the Files tab", keys: primaryHint("s") },
      { id: "preview", label: "Markdown preview or source", description: "In the Files tab", keys: cmd("v", { shift: true }) },
      { id: "step-files", label: "Next or previous file", description: "In the Files and review tabs", keys: isMac ? "⌃⌥↓  ⌃⌥↑" : "Ctrl+Alt+PgDn  Ctrl+Alt+PgUp" },
      { id: "reveal", label: revealLabel(), description: "The open file", keys: cmd("r", { alt: true }) },
      { id: "copy-path", label: "Copy the file's path", description: "Add ⇧ for the path inside the project", keys: cmd("c", { alt: true }) },
    ],
  },
  {
    id: "input",
    title: "Message input",
    shortcuts: [
      { id: "toggle-input", label: "Show or hide the input", description: "Under the focused terminal", keys: cmd("i") },
      { id: "newline", label: "New line", description: "Without sending", keys: enterHint({ shift: true }) },
      { id: "send-in-place", label: "Send without scrolling", description: "The chat stays where you're reading", keys: enterHint({ meta: true, shift: true }) },
      { id: "send-later", label: "Send later", description: "Pick a time to send the message", keys: enterHint({ alt: true }) },
      { id: "send-when-done", label: "Send when done", description: "Sends once the agent finishes its turn", keys: enterHint({ alt: true, shift: true }) },
      { id: "agent-mode", label: "Switch the agent's mode", description: "Plan, accept edits and the rest, as in the terminal", keys: chordLabel({ key: "Tab", shift: true }) },
      { id: "recall", label: "Recall past messages", description: "At the start of the input", keys: "↑" },
      { id: "back-to-terminal", label: "Back to the terminal", description: "The input stays open", keys: "Esc" },
    ],
  },
  {
    id: "read-aloud",
    title: "Read aloud",
    tts: true,
    shortcuts: [
      { id: "read", label: "Read the selection", description: "In a chat with nothing selected, its last reply; in an open Markdown file, the file from there on", keys: cmd("l", { shift: true }) },
      { id: "pause", label: "Pause or resume", description: "While reading", keys: chordLabel(PAUSE_CHORD) },
      { id: "stop", label: "Stop reading", description: "While reading", keys: chordLabel(STOP_CHORD) },
    ],
  },
];

export function builtinShortcutGroups(tts: boolean): BuiltinShortcutGroup[] {
  return BUILTIN_SHORTCUT_GROUPS.filter((group) => tts || !group.tts);
}
