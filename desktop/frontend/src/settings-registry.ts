import type { SettingsTab, View } from "./store/app";
import { appIconBadgeWords } from "./appIconBadgeWords";
import { builtinShortcutGroups } from "./builtinShortcuts";
import { HOTKEYS } from "./hotkeys";
import { chordLabel } from "./keys";
import { MACHINE } from "./machineWords";
import { AGENT_ALERT_NAMES } from "./notifications/agentAlertNames";
import { queryTokens, scoreText } from "./palette/match";
import { isMac } from "./platform";
import { removeAppDescription } from "./removeAppCopy";
import { terminalThemeLabel, terminalThemeNames } from "./terminal-themes";
import {
  LOCAL_MACHINE,
  machineNames,
  reaches,
  type MachineNames,
  type SettingsMachine,
  type SettingsReach,
} from "./settingsMachine";

export type SettingsFlag = "experimentalTTS";

export type SettingsRowEntry = {
  kind: "row";
  tab: SettingsTab;
  id: string;
  label: string;
  // Unset where the label and what the page shows already say it all.
  description?: string;
  keywords?: string[];
  // Backed by something only macOS has; the row and its search entry are
  // hidden elsewhere.
  macOnly?: boolean;
  // The row to land on while this one isn't drawn: the switch it is nested
  // under, or the setting it waits for.
  parent?: string;
  // Which connected machines it can be changed on; unset, only this one.
  reach?: SettingsReach;
};

export type SettingsViewEntry = {
  kind: "view";
  view: View;
  id: string;
  label: string;
  description: string;
  // The page it's a part of, when `label` doesn't name that.
  page?: string;
  // On a page of the app rather than in Settings: found after what Settings has.
  elsewhere?: boolean;
  // The project whose page that is.
  project?: string;
  keywords?: string[];
  // Which connected machines it opens for; unset, only this one.
  reach?: SettingsReach;
};

export type SettingsSearchEntry = SettingsRowEntry | SettingsViewEntry;

// A row's text names the machine it sets, which may be a connected one.
type RowText = string | ((names: MachineNames) => string);

type RowSpec = Omit<SettingsRowEntry, "label" | "description"> & {
  label: RowText;
  description?: RowText;
};

export type SettingsNavItem =
  | { kind: "tab"; tab: SettingsTab; label: string; flag?: SettingsFlag }
  | { kind: "view"; view: View; label: string; reach?: SettingsReach };

export interface SettingsNavGroup {
  title: string;
  items: SettingsNavItem[];
}

export const TAB_TITLES: Record<SettingsTab, string> = {
  general: "General",
  notifications: "Notifications",
  mail: "Mail accounts",
  terminal: "Terminal",
  shortcuts: "Shortcuts",
  tts: "Text to Speech",
  agents: "Agents",
  accounts: "Accounts & usage",
  generate: "Images & speech",
  git: "Git",
  templates: "Templates",
  backup: "Backup & transfer",
  mobile: "Mobile devices",
  connections: "Connections",
};

export const NAV_GROUPS: SettingsNavGroup[] = [
  {
    title: "App",
    items: [
      { kind: "tab", tab: "general", label: "General" },
      { kind: "tab", tab: "notifications", label: "Notifications" },
      { kind: "tab", tab: "mail", label: "Mail accounts" },
      { kind: "tab", tab: "terminal", label: "Terminal" },
      { kind: "tab", tab: "shortcuts", label: "Shortcuts" },
    ],
  },
  {
    title: "AI",
    items: [
      { kind: "tab", tab: "agents", label: "Agents" },
      { kind: "tab", tab: "accounts", label: "Accounts & usage" },
      { kind: "tab", tab: "generate", label: "Images & speech" },
      { kind: "tab", tab: "tts", label: "Text to Speech", flag: "experimentalTTS" },
    ],
  },
  {
    title: "Projects & data",
    items: [
      { kind: "tab", tab: "git", label: "Git" },
      { kind: "tab", tab: "templates", label: "Templates" },
      { kind: "tab", tab: "backup", label: "Backup & transfer" },
      { kind: "view", view: "global-config", label: "Global config", reach: "any" },
    ],
  },
  {
    title: "Devices",
    items: [
      { kind: "tab", tab: "mobile", label: "Mobile devices" },
      { kind: "tab", tab: "connections", label: "Connections" },
    ],
  },
];

// A connected machine's Settings shows only the pages that have something to
// change there.
export function visibleNavGroups(
  flags: { experimentalTTS: boolean },
  machine: SettingsMachine = LOCAL_MACHINE,
): SettingsNavGroup[] {
  const reachable = (tab: SettingsTab) =>
    rowEntries().some((row) => row.tab === tab && reaches(machine, row.reach));
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.kind === "tab"
        ? (!item.flag || flags[item.flag]) && reachable(item.tab)
        : reaches(machine, item.reach),
    ),
  })).filter((group) => group.items.length > 0);
}

// Static rows are the single source of truth for their label/description:
// Settings.tsx spreads them into the rendered row via `rowProps`, so the search
// index and the UI can never drift. Dynamic-description rows (updates, hooks,
// Kokoro, TTS enable) keep a stable searchable description here while rendering
// their live status separately.
export const ROWS = {
  "general.theme": {
    kind: "row",
    tab: "general",
    id: "general.theme",
    reach: "attended",
    label: "Theme",
    description: ({ thisMachine }) => `System follows ${thisMachine}'s light or dark mode`,
    keywords: ["appearance", "dark", "light", "mode", "color"],
  },
  "general.interfaceSize": {
    kind: "row",
    tab: "general",
    id: "general.interfaceSize",
    label: "Interface size",
    description: "Sidebar, menus and dialogs. Terminal text has its own size",
    keywords: ["zoom", "scale", "scaling", "bigger", "smaller", "larger", "text size", "font size", "ui size", "accessibility", "display", "monitor", "4k", "hidpi"],
  },
  "general.openAtLogin": {
    kind: "row",
    tab: "general",
    id: "general.openAtLogin",
    label: "Open at login",
    description: `Start lpm when you log in to ${MACHINE.thisMachine}, so it's back after a restart`,
    keywords: ["launch", "startup", "start", "restart", "reboot", "boot", "login items", "autostart", "sign in", "automatically"],
  },
  "general.doubleClick": {
    kind: "row",
    tab: "general",
    id: "general.doubleClick",
    reach: "attended",
    label: "Double-click to start/stop",
    description: "Double-click a project in the sidebar to start it, or stop it if it's running",
    keywords: ["toggle", "run"],
  },
  "general.stopServicesOnQuit": {
    kind: "row",
    tab: "general",
    id: "general.stopServicesOnQuit",
    label: "Stop services when lpm quits",
    description: "Otherwise they keep running with lpm closed. A restart for an update never stops them",
    keywords: ["quit", "close", "exit", "dev server", "servers", "ports", "running", "background", "battery", "memory"],
  },
  "general.sidebarRows": {
    kind: "row",
    tab: "general",
    id: "general.sidebarRows",
    reach: "attended",
    label: "Project rows",
    description: "Choose what each project in the sidebar shows: branch, changes, pull request, checks, review and more",
    keywords: ["sidebar", "branch", "diff", "pull request", "pr", "checks", "review", "approved", "agents", "idle", "ports", "version", "lines", "details", "layout"],
  },
  "general.defaultDir": {
    kind: "row",
    tab: "general",
    id: "general.defaultDir",
    reach: "any",
    label: "Default project directory",
    description: "Where Add project and Clone look first, and where global terminals open",
    keywords: ["folder", "location", "path"],
  },
  "general.keepAwake": {
    kind: "row",
    tab: "general",
    id: "general.keepAwake",
    reach: "attended",
    label: ({ thisMachine }) => `Keep ${thisMachine} awake`,
    // The page says where Keep awake is now; this holds wherever it is.
    description: "While agents work, or until you turn it off. For a set time, use Keep awake in the sidebar",
    keywords: ["keep awake", "sleep", "on", "off", "power", "caffeinate", "amphetamine", "insomnia", "coffee", "cup"],
  },
  "general.keepAwakeTail": {
    kind: "row",
    tab: "general",
    id: "general.keepAwakeTail",
    reach: "attended",
    label: "After agents finish, stay awake",
    description: ({ thisMachine }) =>
      `How long Keep awake while agents work holds ${thisMachine} after the last one finishes`,
    keywords: ["keep awake", "awake", "sleep", "agents", "idle", "power", "caffeinate", "amphetamine", "insomnia"],
  },
  "general.keepAwakeWaiting": {
    kind: "row",
    tab: "general",
    id: "general.keepAwakeWaiting",
    reach: "attended",
    label: "Count agents that wait for me",
    description: ({ thisMachine }) => `Otherwise only agents at work keep ${thisMachine} awake`,
    keywords: ["keep awake", "awake", "sleep", "agents", "waiting", "question", "answer", "night"],
  },
  "general.keepAwakeScreen": {
    kind: "row",
    tab: "general",
    id: "general.keepAwakeScreen",
    reach: "attended",
    label: "Keep the screen on too",
    description: ({ thisMachine }) => `Otherwise the display sleeps as usual while ${thisMachine} stays awake`,
    keywords: ["keep awake", "display", "screen", "monitor", "sleep", "dim"],
  },
  "general.keepAwakeBattery": {
    kind: "row",
    tab: "general",
    id: "general.keepAwakeBattery",
    reach: "attended",
    label: "Keep awake on battery",
    description: ({ thisMachine }) => `Otherwise Keep awake holds only while ${thisMachine} is plugged in`,
    keywords: ["keep awake", "battery", "power", "laptop", "unplugged", "sleep"],
  },
  "general.keepAwakeFloor": {
    kind: "row",
    tab: "general",
    id: "general.keepAwakeFloor",
    reach: "attended",
    label: "Stop at battery level",
    description: "Let it sleep once the battery drops this low",
    keywords: ["keep awake", "battery", "percent", "low", "charge"],
    parent: "general.keepAwakeBattery",
  },
  "general.version": {
    kind: "row",
    tab: "general",
    id: "general.version",
    reach: "any",
    label: "Version",
    description: "The lpm running here, and what changed in it",
    keywords: ["build", "about"],
  },
  "general.updates": {
    kind: "row",
    tab: "general",
    id: "general.updates",
    label: "Updates",
    description: "Check for and install new versions",
    keywords: ["upgrade", "update", "new version", "what's new", "release notes", "when agents finish", "when done", "safe to update"],
  },
  "general.updateChannel": {
    kind: "row",
    tab: "general",
    id: "general.updateChannel",
    reach: "any",
    label: "Update channel",
    description: "Beta gets new versions first. They may be less stable",
    keywords: ["beta", "stable", "pre-release", "early access", "roll back", "rollback", "downgrade"],
    parent: "general.updates",
  },
  "general.idleUpdates": {
    kind: "row",
    tab: "general",
    id: "general.idleUpdates",
    label: "Install automatically",
    description: "When you've been away 10 minutes and no agent is working",
    keywords: ["install updates when idle", "automatic", "auto update", "upgrade", "away", "background", "unattended"],
    parent: "general.updates",
  },
  "general.crashReports": {
    kind: "row",
    tab: "general",
    id: "general.crashReports",
    reach: "any",
    label: "Send crash reports",
    description: "Tell lpm's developers when the app breaks, so it can be fixed",
    keywords: ["privacy", "sentry", "telemetry", "diagnostics", "error", "bug", "panic", "analytics", "data"],
  },
  "general.dailyPing": {
    kind: "row",
    tab: "general",
    id: "general.dailyPing",
    reach: "any",
    label: "Send daily usage ping",
    description: "Lets lpm's developers count how many computers use it. Nothing in it identifies you",
    keywords: ["privacy", "telemetry", "analytics", "active users", "statistics", "count", "data", "tracking"],
  },
  "general.servicesBuild": {
    kind: "row",
    tab: "general",
    id: "general.servicesBuild",
    label: "Restart services",
    description: "Services still running on the version from before an update",
    keywords: ["services", "old version", "outdated", "daemon", "update"],
    parent: "general.updates",
  },
  "general.removeApp": {
    kind: "row",
    tab: "general",
    id: "general.removeApp",
    label: "Remove app",
    description: removeAppDescription(),
    keywords: ["uninstall", "delete", "trash"],
  },
  "notifications.channels": {
    kind: "row",
    tab: "notifications",
    id: "notifications.channels",
    reach: "attended",
    label: "Where notifications reach you",
    description: "For each kind of news: a toast in the app, a sound, or a system banner",
    keywords: ["sound", "banner", "toast", "alert", "chime", "system", "desktop", "away", "agent", "automation", "ci", "checks", "github actions", "build failed"],
  },
  "notifications.testBanner": {
    kind: "row",
    tab: "notifications",
    id: "notifications.testBanner",
    label: "Test a banner",
    description:
      "It comes after 5 seconds, so you can switch to another app. Nothing there? Let lpm show notifications in your system's settings.",
    keywords: ["banner", "notification", "try", "check", "blocked", "permission", "focus", "do not disturb", "system settings", "missing"],
  },
  "notifications.doneSoundAfter": {
    kind: "row",
    tab: "notifications",
    id: "notifications.doneSoundAfter",
    // Hidden while finishing makes no sound.
    parent: "notifications.channels",
    reach: "attended",
    label: "Only after",
    description: "Shorter turns finish without a sound",
    keywords: ["finished sound", "agent finished", "quick", "short", "seconds", "minute", "silent", "quiet", "length", "how long"],
  },
  "notifications.projects": {
    kind: "row",
    tab: "notifications",
    id: "notifications.projects",
    label: "Projects",
    description: "The projects you made quieter or gave a sound of their own on this computer",
    keywords: ["mute", "snooze", "quiet", "silence", "do not disturb", "per project", "sound", "bell", "marimba", "soft", "custom sound", "audio file", "system sound", "only when it needs me", "off"],
  },
  "notifications.holdWhileTyping": {
    kind: "row",
    tab: "notifications",
    id: "notifications.holdWhileTyping",
    reach: "attended",
    label: "Hold toasts while I type",
    description: "They wait until you stop typing in the message input, then show",
    keywords: ["toast", "composer", "typing", "quiet", "focus", "interrupt"],
  },
  "notifications.quietHours": {
    kind: "row",
    tab: "notifications",
    id: "notifications.quietHours",
    reach: "attended",
    label: "Quiet hours",
    description: "Sounds and banners wait between two times, then arrive together",
    keywords: ["do not disturb", "dnd", "night", "overnight", "sleep", "schedule", "silence", "mute", "snooze", "hold", "sound", "banner", "focus"],
  },
  "notifications.appIconBadge": {
    kind: "row",
    tab: "notifications",
    id: "notifications.appIconBadge",
    ...appIconBadgeWords(),
    keywords: ["badge", "dock", "taskbar", "launcher", "icon", "count", "number", "waiting", "needs you", "unread", "agent"],
  },
  "notifications.weeklyRecap": {
    kind: "row",
    tab: "notifications",
    id: "notifications.weeklyRecap",
    label: "Weekly recap",
    description: "On Mondays, a notification when last week's recap is ready",
    keywords: ["recap", "week", "weekly", "summary", "share", "stats", "monday", "toast", "notification"],
  },
  "notifications.telegram": {
    kind: "row",
    tab: "notifications",
    id: "notifications.telegram",
    reach: "any",
    label: "Telegram",
    description: "Send automation results to a Telegram chat and answer their questions there",
    keywords: ["telegram", "bot", "chat", "automation", "job", "send to", "message"],
  },
  "mail.accounts": {
    kind: "row",
    tab: "mail",
    id: "mail.accounts",
    reach: "any",
    label: "Gmail",
    description: "Start automations when an email arrives",
    keywords: ["gmail", "email", "mail", "inbox", "imap", "app password", "automation", "event", "google"],
  },
  "notifications.sendToRequest": {
    kind: "row",
    tab: "notifications",
    id: "notifications.sendToRequest",
    reach: "any",
    label: "Another place to send results",
    description: "Slack, Discord, email… ask for the one you'd use",
    keywords: ["slack", "discord", "email", "webhook", "request", "github", "send to", "automation"],
  },
  "shortcut.quickTerminal": {
    kind: "row",
    tab: "shortcuts",
    id: "shortcut.quickTerminal",
    label: "Quick terminal",
    description: "Drops a terminal over whatever app is in front, in the project last open in lpm",
    keywords: ["keyboard", "hotkey", "shortcut", "global", "quake", "dropdown", "terminal", "any app"],
  },
  "terminal.importLook": {
    kind: "row",
    tab: "terminal",
    id: "terminal.importLook",
    reach: "attended",
    label: "Use another terminal's look",
    description: "Font, size and colors from Ghostty, iTerm2, Kitty, Alacritty or Windows Terminal",
    keywords: ["import", "ghostty", "iterm", "iterm2", "kitty", "alacritty", "windows terminal", "migrate", "copy", "theme", "colors"],
  },
  "terminal.fontFamily": {
    kind: "row",
    tab: "terminal",
    id: "terminal.fontFamily",
    reach: "attended",
    label: "Font",
    description: ({ thisMachine }) => `Any monospaced font installed on ${thisMachine}`,
    keywords: ["font", "typeface", "monospace", "font family"],
  },
  "terminal.fontSize": {
    kind: "row",
    tab: "terminal",
    id: "terminal.fontSize",
    reach: "attended",
    label: "Font size",
    description: "How big the terminal's text is",
    keywords: ["zoom", "text size"],
  },
  "terminal.lineHeight": {
    kind: "row",
    tab: "terminal",
    id: "terminal.lineHeight",
    reach: "attended",
    label: "Line height",
    description: "Space between lines. 1.0 is the tightest",
    keywords: ["spacing", "leading"],
  },
  "terminal.history": {
    kind: "row",
    tab: "terminal",
    id: "terminal.history",
    reach: "attended",
    label: "History",
    description:
      "Output each terminal keeps to scroll and search. A full one takes about 75 MB of memory at 50,000 lines, 150 MB at 100,000",
    keywords: ["scrollback", "scroll", "buffer", "lines", "output", "log", "memory"],
  },
  "terminal.theme": {
    kind: "row",
    tab: "terminal",
    id: "terminal.theme",
    reach: "attended",
    label: "Theme",
    keywords: [
      "color",
      "colour",
      "color scheme",
      "palette",
      "appearance",
      "light",
      "dark",
      ...terminalThemeNames.map(terminalThemeLabel),
    ],
  },
  "terminal.themeFollow": {
    kind: "row",
    tab: "terminal",
    id: "terminal.themeFollow",
    reach: "attended",
    label: "Follow app appearance",
    description: "One terminal theme for dark mode and one for light, switching with the app",
    keywords: ["theme", "light", "dark", "system", "auto", "match", "mode", "color"],
  },
  "terminal.shell": {
    kind: "row",
    tab: "terminal",
    id: "terminal.shell",
    reach: "attended",
    label: "New terminals open",
    description: "For plain terminals. Services, actions and agents keep the login shell",
    keywords: ["shell", "zsh", "bash", "fish", "nushell", "powershell", "pwsh", "cmd", "command prompt", "git bash", "wsl", "default shell"],
  },
  "terminal.cmdLineKeys": {
    kind: "row",
    tab: "terminal",
    id: "terminal.cmdLineKeys",
    label: "Edit the line with ⌘ keys",
    description: "⌘← and ⌘→ jump to the start and end, ⌘⌫ deletes to the start. Turn off if tmux uses Control-A",
    keywords: ["cmd", "command", "arrow", "home", "end", "beginning of line", "ctrl-a", "readline", "natural text editing", "ghostty", "tmux", "vim"],
    macOnly: true,
  },
  "terminal.openInDefaultApp": {
    kind: "row",
    tab: "terminal",
    id: "terminal.openInDefaultApp",
    reach: "attended",
    label: "Open files in default app",
    description: ({ thisMachine }) =>
      `Clicking a file path opens it in the app ${thisMachine} normally uses, instead of lpm's preview`,
    keywords: ["file", "preview", "editor"],
  },
  "terminal.filesTreeSide": {
    kind: "row",
    tab: "terminal",
    id: "terminal.filesTreeSide",
    reach: "attended",
    label: "Files tree position",
    description: "Which side of the Files tab the folder tree sits on",
    keywords: ["files", "tree", "sidebar", "left", "right", "browser"],
  },
  "terminal.appTips": {
    kind: "row",
    tab: "terminal",
    id: "terminal.appTips",
    reach: "attended",
    label: "App tips",
    description: "A rotating tip or video lesson under each terminal",
    keywords: ["hints", "tips", "lessons", "videos", "youtube"],
  },
  "generate.geminiKey": {
    kind: "row",
    tab: "generate",
    id: "generate.geminiKey",
    reach: "any",
    label: "Google Gemini",
    description: "Nano Banana images and Gemini voices",
    keywords: ["nano banana", "gemini", "google", "api key", "image", "secret"],
  },
  "generate.openaiKey": {
    kind: "row",
    tab: "generate",
    id: "generate.openaiKey",
    reach: "any",
    label: "OpenAI",
    description: "Speech and GPT Image. The same key Text to Speech uses",
    keywords: ["openai", "gpt image", "speech", "audio", "api key", "secret"],
  },
  "generate.googleCloudKey": {
    kind: "row",
    tab: "generate",
    id: "generate.googleCloudKey",
    reach: "any",
    label: "Google Cloud",
    description: "Chirp 3 HD, Studio, Neural2 and WaveNet voices",
    keywords: ["google cloud", "text-to-speech", "chirp", "wavenet", "neural2", "studio", "api key", "secret"],
  },
  "generate.approval": {
    kind: "row",
    tab: "generate",
    id: "generate.approval",
    reach: "any",
    label: "Approval",
    description: "Whether lpm asks before an agent makes an image or audio",
    keywords: ["allow", "ask", "agent", "image", "speech"],
  },
  "generate.dailyLimit": {
    kind: "row",
    tab: "generate",
    id: "generate.dailyLimit",
    reach: "any",
    label: "Daily limit",
    description: "Past it, every request asks again, whatever the approval setting",
    keywords: ["cost", "spend", "budget", "money"],
  },
  "generate.imageModel": {
    kind: "row",
    tab: "generate",
    id: "generate.imageModel",
    reach: "any",
    label: "Image model",
    description: "Used when a request doesn't name one",
    keywords: ["nano banana", "gpt image", "model", "image"],
  },
  "generate.speechModel": {
    kind: "row",
    tab: "generate",
    id: "generate.speechModel",
    reach: "any",
    label: "Speech model",
    description: "Used when a request doesn't name one",
    keywords: ["speech", "audio", "model", "gpt", "realtime", "gemini", "chirp", "tts"],
  },
  "generate.voice": {
    kind: "row",
    tab: "generate",
    id: "generate.voice",
    reach: "any",
    label: "Voice",
    description: "Used when a request doesn't name one",
    keywords: ["speech", "audio", "voice", "mp3"],
  },
  "generate.keepOutOfGit": {
    kind: "row",
    tab: "generate",
    id: "generate.keepOutOfGit",
    reach: "any",
    label: "Keep generated/ out of Git",
    description: "Files go to generated/ in the project unless the agent names another place",
    keywords: ["git", "ignore", "folder", "generated"],
  },
  "generate.videoAnswers": {
    kind: "row",
    tab: "generate",
    id: "generate.videoAnswers",
    label: "Video answers",
    description: "Who narrates, the voice and the quality",
    keywords: ["video", "narrator", "narration", "explaincast", "explainer", "local voice", "openai", "google"],
  },
  "generate.usage": {
    kind: "row",
    tab: "generate",
    id: "generate.usage",
    reach: "any",
    label: "This month",
    description: "Everything agents made through lpm, on every project",
    keywords: ["usage", "cost", "spend"],
  },
  "tts.enable": {
    kind: "row",
    tab: "tts",
    id: "tts.enable",
    reach: "attended",
    label: "Enable",
    description: "Read terminal text and answers aloud",
    keywords: ["speech", "voice", "read aloud", "kokoro", "phonon", "tts"],
  },
  "tts.engine": {
    kind: "row",
    tab: "tts",
    id: "tts.engine",
    reach: "attended",
    label: "Engine",
    description: ({ thisComputer }) => `Kokoro or Phonon on ${thisComputer}, or OpenAI's or Google's voices`,
    keywords: ["speech", "kokoro", "phonon", "openai", "google", "gemini", "engine", "voice", "cloud"],
    parent: "tts.enable",
  },
  "tts.model": {
    kind: "row",
    tab: "tts",
    id: "tts.model",
    reach: "attended",
    label: "Model",
    description: "Which OpenAI or Google speech model reads, and what a minute costs",
    keywords: ["speech", "model", "gpt", "realtime", "gemini", "chirp", "studio", "neural2", "wavenet", "tts-1"],
    parent: "tts.engine",
  },
  "tts.language": {
    kind: "row",
    tab: "tts",
    id: "tts.language",
    reach: "attended",
    label: "Language",
    description: "The language a Google Cloud voice speaks",
    keywords: ["speech", "language", "locale", "google cloud"],
    parent: "tts.model",
  },
  "tts.cloudVoice": {
    kind: "row",
    tab: "tts",
    id: "tts.cloudVoice",
    reach: "attended",
    label: "Voice",
    description: "The cloud voice that reads, with a sample to hear",
    keywords: ["speech", "voice", "openai", "google", "gemini", "marin", "kore"],
    parent: "tts.engine",
  },
  "tts.key": {
    kind: "row",
    tab: "tts",
    id: "tts.key",
    reach: "attended",
    label: "API key",
    description: ({ thisComputer, peer }) =>
      isMac && !peer
        ? "The key the cloud voice bills, in the macOS Keychain"
        : `The key the cloud voice bills, stored on ${thisComputer}`,
    keywords: ["speech", "openai", "google", "gemini", "api key", "keychain", "secret"],
    parent: "tts.engine",
  },
  "tts.voice": {
    kind: "row",
    tab: "tts",
    id: "tts.voice",
    reach: "attended",
    label: "Voice",
    description: "Play ▶ to hear it first",
    keywords: ["speech", "kokoro", "phonon"],
    parent: "tts.engine",
  },
  "tts.speed": {
    kind: "row",
    tab: "tts",
    id: "tts.speed",
    reach: "attended",
    label: "Speed",
    description: "Playback speed",
    keywords: ["speech", "rate"],
    parent: "tts.enable",
  },
  "tts.kokoro": {
    kind: "row",
    tab: "tts",
    id: "tts.kokoro",
    reach: "attended",
    label: "Kokoro Engine",
    description: "Kokoro TTS engine",
    keywords: ["speech", "install", "engine"],
    parent: "tts.engine",
  },
  "tts.phonon": {
    kind: "row",
    tab: "tts",
    id: "tts.phonon",
    reach: "attended",
    label: "Phonon Engine",
    description: "Phonon TTS engine",
    keywords: ["speech", "install", "engine"],
    parent: "tts.engine",
  },
  "agents.keepRunning": {
    kind: "row",
    tab: "agents",
    id: "agents.keepRunning",
    reach: "any",
    label: "Keep agents running when lpm quits",
    description:
      "Agents and terminals carry on through a quit, a restart or an update, and their tabs pick up where they are. Applies to tabs opened from now on",
    keywords: ["terminals", "background", "detach", "persist", "restart", "update", "quit", "session", "survive"],
  },
  "terminal.pickAgentOnNewTab": {
    kind: "row",
    tab: "agents",
    id: "terminal.pickAgentOnNewTab",
    reach: "attended",
    label: "Pick an agent for new tabs",
    description: `+ and ${chordLabel({ key: "t", meta: true })} open a picker for the agent, model and first prompt, not a plain terminal`,
    keywords: ["pick agent and model on +", "new tab", "new terminal", "agent", "model", "effort", "level", "claude", "codex", "plus"],
  },
  "terminal.input": {
    kind: "row",
    tab: "agents",
    id: "terminal.input",
    reach: "attended",
    label: "Show the message input",
    description: `A box under each terminal for writing to agents. ${chordLabel({ key: "i", meta: true })} shows or hides it`,
    keywords: ["terminal input", "composer", "message", "prompt"],
  },
  "terminal.autoCloseComposer": {
    kind: "row",
    tab: "agents",
    id: "terminal.autoCloseComposer",
    reach: "attended",
    label: "Close a prompt once it's sent",
    description: "With several prompts open, sending one closes its tab",
    keywords: ["auto close composer on send", "composer", "send", "draft"],
  },
  "agents.quickActions": {
    kind: "row",
    tab: "agents",
    id: "agents.quickActions",
    label: "Refine with AI",
    description: "The rewrites its menu offers in the prompt box. lpm Link shows them too",
    keywords: ["quick actions", "composer actions", "rewrite", "prompt", "instruction", "snippet", "template"],
  },
  "ai.voiceToText": {
    kind: "row",
    tab: "agents",
    id: "ai.voiceToText",
    label: "Dictation",
    description: "Speak your prompts with VoiceToText, a separate Mac app",
    keywords: ["voicetotext", "dictation", "speech", "voice", "dictate", "shortcut", "microphone", "mic"],
    macOnly: true,
  },
  "general.keepFinishedAgents": {
    kind: "row",
    tab: "agents",
    id: "general.keepFinishedAgents",
    reach: "any",
    label: "Keep finished agents until archived",
    description: "Opening a finished agent marks it seen instead of removing its row",
    keywords: ["archive", "sidebar", "agent", "finished", "seen", "done", "read", "dismiss"],
  },
  "general.autoArchiveAgents": {
    kind: "row",
    tab: "agents",
    id: "general.autoArchiveAgents",
    reach: "any",
    label: "Archive seen agents after",
    description: "Counted from when you last opened the agent",
    parent: "general.keepFinishedAgents",
    keywords: ["archive seen agents automatically", "archive", "sidebar", "agent", "seen", "expire", "clean up", "automatic", "never", "minutes", "hours", "days"],
  },
  "general.seenAgentsShown": {
    kind: "row",
    tab: "agents",
    id: "general.seenAgentsShown",
    reach: "any",
    label: "Seen agents per project",
    description: "Any more fold into a “more seen” line",
    parent: "general.keepFinishedAgents",
    keywords: ["archive", "sidebar", "agent", "seen", "fold", "limit"],
  },
  "general.showPinnedAgentTabs": {
    kind: "row",
    tab: "agents",
    id: "general.showPinnedAgentTabs",
    reach: "any",
    label: "Keep pinned tabs in the sidebar",
    description: "A pinned agent tab stays listed even with nothing running",
    keywords: ["pin", "pinned", "tab", "sidebar", "agent", "always", "show", "list", "fold"],
  },
  "ai.statusLine": {
    kind: "row",
    tab: "agents",
    id: "ai.statusLine",
    reach: "any",
    label: "Claude Code status line",
    description: "What shows under every Claude Code prompt",
    keywords: ["statusline", "status line", "claude", "template", "meter", "custom", "segments", "separator", "ai", "generate", "preview"],
  },
  "ai.claudeHooks": {
    kind: "row",
    tab: "agents",
    id: "ai.claudeHooks",
    reach: "any",
    label: "Claude Code progress",
    description: "Shows what each Claude agent is doing, live in the sidebar. If it stops updating, Check repairs it",
    keywords: ["claude code hooks", "hooks", "progress", "sidebar", "claude", "repair"],
  },
  "ai.codexStatusLine": {
    kind: "row",
    tab: "agents",
    id: "ai.codexStatusLine",
    reach: "any",
    label: "Codex status line",
    description: "What shows at the bottom of Codex",
    keywords: ["codex cli status line", "statusline", "status line", "codex", "footer", "fields", "items", "preview"],
  },
  "general.agentTools": {
    kind: "row",
    tab: "agents",
    id: "general.agentTools",
    label: "lpm skills and CLI",
    description: "Teach Claude Code, Codex, Gemini and OpenCode to run lpm for you. Shows the installed versions",
    keywords: ["agent tools", "skill", "skills", "cli", "command line", "claude code", "codex", "gemini", "opencode"],
  },
  "ai.accounts": {
    kind: "row",
    tab: "accounts",
    id: "ai.accounts",
    reach: "any",
    label: "Claude accounts",
    description: "Every Claude login lpm knows here. Sign in, sign in again, rename or remove each one",
    keywords: ["login", "sign in", "account", "accounts", "multiple", "switch", "turn order", "claude", "ai & integrations"],
  },
  "ai.addClaudeAccount": {
    kind: "row",
    tab: "accounts",
    id: "ai.addClaudeAccount",
    reach: "any",
    label: "Add a Claude account",
    description: "Another Claude login, like Work or Personal, for some projects or for switching near a limit",
    keywords: ["new account", "second login", "second account", "another account", "add login", "sign in", "log in", "multiple"],
    parent: "ai.accounts",
  },
  "ai.codexAccounts": {
    kind: "row",
    tab: "accounts",
    id: "ai.codexAccounts",
    reach: "any",
    label: "Codex accounts",
    description: "Every Codex login lpm knows here. Pick the one a project uses in its menu, under More",
    keywords: ["login", "sign in", "account", "accounts", "multiple", "switch", "codex", "chatgpt", "openai"],
  },
  "ai.addCodexAccount": {
    kind: "row",
    tab: "accounts",
    id: "ai.addCodexAccount",
    reach: "any",
    label: "Add a Codex account",
    description: "Another ChatGPT login, like Work or Personal, for some projects",
    keywords: ["new account", "second login", "second account", "another account", "add login", "sign in", "log in", "multiple", "openai"],
    parent: "ai.codexAccounts",
  },
  "ai.askOrgAccount": {
    kind: "row",
    tab: "accounts",
    id: "ai.askOrgAccount",
    reach: "any",
    label: "Ask before using an organization's account",
    description: "Outside personal Pro and Max plans, use can be billed to the organization. Projects and automations already on it don't ask",
    keywords: ["work", "team", "enterprise", "company", "billing", "confirm", "warn", "account", "accounts", "claude"],
    parent: "ai.accounts",
  },
  "ai.accountSwitching": {
    kind: "row",
    tab: "accounts",
    id: "ai.accountSwitching",
    reach: "any",
    label: "Switch accounts automatically",
    description: "New Claude sessions move to the next account as one nears its 5-hour or weekly limit",
    keywords: ["switch", "rotate", "rotation", "turn order", "before switching", "ask me first", "limit", "usage", "pool", "accounts", "claude", "5-hour", "weekly"],
    parent: "ai.accounts",
  },
  "accounts.readClaudeUsage": {
    kind: "row",
    tab: "accounts",
    id: "accounts.readClaudeUsage",
    reach: "any",
    label: "Read Claude usage",
    description: "Adds lpm to Claude Code's status line so it can see your 5-hour and weekly limits. Switching accounts needs it",
    keywords: ["usage meters", "claude usage meters", "limits", "rate limit", "quota", "5-hour", "weekly", "status line"],
  },
  "accounts.remindLimitResets": {
    kind: "row",
    tab: "accounts",
    id: "accounts.remindLimitResets",
    reach: "any",
    label: "Tell me when a used-up limit resets",
    description: "A notification here and on your phone, for every Claude and Codex account",
    keywords: ["reminder", "remind", "bell", "limit", "reset", "notification", "5-hour", "weekly", "used up"],
  },
  "accounts.sidebarUsage": {
    kind: "row",
    tab: "accounts",
    id: "accounts.sidebarUsage",
    reach: "attended",
    label: "Show usage in the sidebar",
    description: "A small meter just above the sidebar footer",
    keywords: ["usage", "meter", "sidebar", "limits", "quota"],
  },
  "accounts.sidebarUsageTools": {
    kind: "row",
    tab: "accounts",
    id: "accounts.sidebarUsageTools",
    reach: "attended",
    label: "Tools in the meter",
    description: "Which plans the meter follows",
    parent: "accounts.sidebarUsage",
    keywords: ["usage", "meter", "sidebar", "claude", "codex"],
  },
  "accounts.sidebarUsageWindow": {
    kind: "row",
    tab: "accounts",
    id: "accounts.sidebarUsageWindow",
    reach: "attended",
    label: "Limit in the meter",
    description: "“Whichever is higher” shows the limit you're closer to hitting",
    parent: "accounts.sidebarUsage",
    keywords: ["usage", "meter", "sidebar", "5-hour", "weekly", "window"],
  },
  usage: {
    kind: "row",
    tab: "accounts",
    id: "usage",
    label: "Open usage",
    description: "See how much of each Claude and Codex plan you've used",
    keywords: ["usage limits", "rate limit", "quota", "claude", "codex", "plan", "meter"],
  },
  "general.checkOrigin": {
    kind: "row",
    tab: "git",
    id: "general.checkOrigin",
    reach: "any",
    label: "Check for new commits",
    description: "Marks projects that have new commits to pull, checking in the background",
    keywords: ["git", "fetch", "pull", "behind", "origin", "remote", "sync"],
  },
  "general.autoPull": {
    kind: "row",
    tab: "git",
    id: "general.autoPull",
    reach: "any",
    label: "Auto pull",
    description: "Pulls new commits when a branch has no local changes. Pick projects, or exceptions, in each project's Git menu",
    parent: "general.checkOrigin",
    keywords: ["git", "pull", "automatic", "fast-forward", "origin", "update", "sync", "duplicates"],
  },
  "git.pullStrategy": {
    kind: "row",
    tab: "git",
    id: "git.pullStrategy",
    reach: "any",
    label: "When pulling",
    description: "What happens when your branch and the remote have both changed. The Pull menu uses this too",
    keywords: ["pull", "rebase", "merge", "ff-only", "fast-forward", "strategy"],
  },
  "git.pullAutostash": {
    kind: "row",
    tab: "git",
    id: "git.pullAutostash",
    reach: "any",
    label: "Stash my changes before pulling",
    description: "Pull with uncommitted changes, then put them back",
    keywords: ["autostash", "stash", "pull", "uncommitted"],
  },
  "git.pushMode": {
    kind: "row",
    tab: "git",
    id: "git.pushMode",
    reach: "any",
    label: "When pushing",
    description: "Force with lease rewrites the remote branch only if nobody pushed to it since your last fetch. The Push menu uses this too",
    keywords: ["push", "force", "force-with-lease", "mode"],
  },
  "git.pushTags": {
    kind: "row",
    tab: "git",
    id: "git.pushTags",
    reach: "any",
    label: "Push tags too",
    description: "Send local tags with each push",
    keywords: ["push", "tags", "follow-tags"],
  },
  "git.skipHooks": {
    kind: "row",
    tab: "git",
    id: "git.skipHooks",
    reach: "any",
    label: "Skip Git hooks",
    description: "Push or pull without running hooks such as pre-push",
    keywords: ["no-verify", "hooks", "pre-push", "husky", "push", "pull"],
  },
  "git.fetchOptions": {
    kind: "row",
    tab: "git",
    id: "git.fetchOptions",
    reach: "any",
    label: "When fetching",
    description: "Which remotes to fetch, and whether to drop branches and tags deleted there",
    keywords: ["fetch", "prune", "prune tags", "all remotes", "tags"],
  },
  "git.aiModel": {
    kind: "row",
    tab: "agents",
    id: "git.aiModel",
    reach: "any",
    label: "AI model",
    description: "Writes commit messages, PR descriptions and branch names, and improves your prompts",
    keywords: ["model", "agent", "effort", "lpm's ai", "claude", "codex", "generate", "commit message"],
  },
  "git.autoCommitMessage": {
    kind: "row",
    tab: "git",
    id: "git.autoCommitMessage",
    reach: "attended",
    label: "Write commit messages on open",
    description: "The Commit window opens with a message ready",
    keywords: ["auto-generate", "commit", "message", "ai"],
  },
  "git.autoPrDescription": {
    kind: "row",
    tab: "git",
    id: "git.autoPrDescription",
    reach: "attended",
    label: "Write PR descriptions on open",
    description: "The pull request window opens with a title and description ready",
    keywords: ["auto-generate", "pull request", "pr", "description", "ai"],
  },
  "ai.onLimit": {
    kind: "row",
    tab: "git",
    id: "ai.onLimit",
    reach: "any",
    label: "When the Claude account hits a limit",
    description: "For commit messages, PR descriptions, branch names and other AI writing. Claude tabs keep their own",
    keywords: ["usage limit", "rate limit", "5-hour", "weekly", "switch account", "claude account", "ai"],
  },
  "ai.limitFallback": {
    kind: "row",
    tab: "git",
    id: "ai.limitFallback",
    reach: "any",
    label: "When every account is at a limit",
    description: "Write it with another agent instead of stopping",
    keywords: ["usage limit", "fallback", "codex", "gemini", "opencode", "agent", "ai"],
  },
  "ai.commitInstructions": {
    kind: "row",
    tab: "git",
    id: "ai.commitInstructions",
    reach: "any",
    label: "Commit message instructions",
    description: "What AI follows when it writes a commit message. Projects can set their own",
    keywords: ["commit instructions", "git", "message", "prompt", "ai & integrations"],
  },
  "ai.prInstructions": {
    kind: "row",
    tab: "git",
    id: "ai.prInstructions",
    reach: "any",
    label: "Pull request instructions",
    description: "What AI follows when it writes a PR title and description. Projects can set their own",
    keywords: ["pr instructions", "pull request", "git", "prompt"],
  },
  "ai.branchInstructions": {
    kind: "row",
    tab: "git",
    id: "ai.branchInstructions",
    reach: "any",
    label: "Branch name instructions",
    description: "What AI follows when it names a new branch. Projects can set their own",
    keywords: ["git", "branch", "prompt"],
  },
  "templates.list": {
    kind: "row",
    tab: "templates",
    id: "templates.list",
    reach: "any",
    label: "Templates",
    description:
      "Reusable sets of actions and terminals you can apply to multiple projects",
    keywords: ["reusable", "extends", "profile"],
  },
  "backup.export": {
    kind: "row",
    tab: "backup",
    id: "backup.export",
    label: "Export config",
    description: `Saves your projects, templates and settings in one file, to bring to ${MACHINE.anotherMachine}`,
    keywords: ["backup", "archive", "transfer", "to-dos", "memory", "folders", "refine", "new computer"],
  },
  "backup.import": {
    kind: "row",
    tab: "backup",
    id: "backup.import",
    label: "Import config",
    description: "Brings in projects, templates and settings from an exported file. You see what it changes before it runs",
    keywords: ["backup", "archive", "restore", "transfer"],
  },
  "backup.vaultExport": {
    kind: "row",
    tab: "backup",
    id: "backup.vaultExport",
    label: "Back up your key",
    description: "Saves it to a password-protected file. Keep that somewhere safe",
    keywords: ["encryption", "key", "vault"],
  },
  "backup.vaultImport": {
    kind: "row",
    tab: "backup",
    id: "backup.vaultImport",
    label: "Restore your key",
    description: `Loads a saved key so ${MACHINE.thisMachine} can read notes locked with it, if it has no key yet`,
    keywords: ["encryption", "key", "vault"],
  },
  "mobile.devices": {
    kind: "row",
    tab: "mobile",
    id: "mobile.devices",
    reach: "any",
    label: "Mobile devices",
    description: "Pair your iPhone to mirror terminals and control projects",
    keywords: ["iphone", "phone", "ios", "remote"],
  },
  "mobile.tailscale": {
    kind: "row",
    tab: "mobile",
    id: "mobile.tailscale",
    reach: "any",
    label: "Built-in Tailscale",
    description: ({ thisMachine }) =>
      `Reach ${thisMachine} from your phone on any network, without the Tailscale app`,
    keywords: ["tailscale", "tailnet", "vpn", "cellular", "away", "anywhere", "remote"],
  },
  "mobile.keepAwake": {
    kind: "row",
    tab: "mobile",
    id: "mobile.keepAwake",
    reach: "any",
    label: ({ thisMachine }) => `Keep ${thisMachine} awake`,
    description: "While remote control or Allow control is on and it's plugged in",
    keywords: ["sleep", "awake", "power", "battery", "port", "caffeinate", "security code", "identity"],
  },
  "connections.allowControl": {
    kind: "row",
    tab: "connections",
    id: "connections.allowControl",
    label: `Allow control of ${MACHINE.thisMachine}`,
    description: `Lets your other ${MACHINE.plural} work in the projects here`,
    keywords: ["remote", "peer", "host", "pair", "share", "access"],
  },
  "connections.keepAwake": {
    kind: "row",
    tab: "connections",
    id: "connections.keepAwake",
    label: `Keep ${MACHINE.thisMachine} awake`,
    description: `While Allow control is on and it's plugged in, so your other ${MACHINE.plural} can reach it`,
    keywords: ["sleep", "awake", "power", "battery", "caffeinate", "allow control", "peer", "host"],
    parent: "connections.allowControl",
  },
  "connections.peers": {
    kind: "row",
    tab: "connections",
    id: "connections.peers",
    label: "Connections",
    description: "Control another machine's projects from this one",
    keywords: ["peer", "remote", "mac", "linux", "server", "host", "nearby", "discover", "agent", "copy files", "lpm cp", "run commands", "lpm exec", "config", "sync", "access"],
  },
  "connections.addMac": {
    kind: "row",
    tab: "connections",
    id: "connections.addMac",
    label: `Add ${isMac ? "a Mac" : "a computer"}`,
    description: `Paste an invite from ${MACHINE.anotherMachine}, or create one for it`,
    keywords: ["invite", "code", "pair", "pairing", "connect", "nearby", "remote", "new"],
    parent: "connections.peers",
  },
  "connections.addLinuxHost": {
    kind: "row",
    tab: "connections",
    id: "connections.addLinuxHost",
    label: "Add a Linux host",
    description: "Installs lpm on a server over SSH, so its agents keep running there",
    keywords: ["ssh", "server", "linux", "vps", "remote", "connect", "install", "headless", "new"],
    parent: "connections.peers",
  },
  "connections.tailscale": {
    kind: "row",
    tab: "connections",
    id: "connections.tailscale",
    label: "Built-in Tailscale",
    description: `Reach your other ${MACHINE.plural} from any network, without the Tailscale app`,
    keywords: ["tailscale", "tailnet", "vpn", "away", "anywhere", "remote", "peer", "mac", "linux"],
  },
  "connections.port": {
    kind: "row",
    tab: "connections",
    id: "connections.port",
    label: "Port",
    description: `The port other ${MACHINE.plural} connect to`,
    keywords: ["port", "listen", "busy", "peer", "allow control", "network"],
  },
  "connections.hostUpdates": {
    kind: "row",
    tab: "connections",
    id: "connections.hostUpdates",
    label: "Update hosts automatically",
    description:
      "When lpm updates, each Linux host follows once none of its agents are working. Its terminals restart; services keep running.",
    keywords: ["linux", "server", "host", "upgrade", "update", "version", "auto"],
    parent: "connections.peers",
  },
  "connections.sync": {
    kind: "row",
    tab: "connections",
    id: "connections.sync",
    label: "Config sync",
    description: "Mirror projects and settings between connected machines",
    keywords: ["sync", "transfer", "mirror", "config", "peer", "mac", "linux"],
  },
} satisfies Record<string, RowSpec>;

export type SettingsRowId = keyof typeof ROWS;

const VIEW_ENTRIES: SettingsViewEntry[] = [
  {
    kind: "view",
    view: "global-config",
    id: "global-config",
    reach: "any",
    label: "Global config",
    description:
      "Actions and terminals defined in every project. Stored in the global config file.",
    keywords: ["yaml", "global", "every project"],
  },
];

/** Settings on pages of the app itself: Disk space, and a project's Browser &
 *  Sign-ins. */
const ON_DISK_PAGE = { kind: "view", view: "disk", page: "Disk space", elsewhere: true, reach: "any" } as const;

const DISK_ENTRIES: SettingsViewEntry[] = [
  {
    ...ON_DISK_PAGE,
    id: "disk.page",
    label: "Disk space",
    description: "Clear caches and old builds, or have lpm clean them up automatically",
    keywords: ["clean up", "cache", "free up", "storage", "node_modules", "simulators"],
  },
  {
    ...ON_DISK_PAGE,
    id: "disk.automatic",
    label: "Clean up automatically",
    description: "What's ticked on the Disk space page, every day, week or month",
    keywords: ["automatic cleanup", "cache", "free up", "storage", "schedule"],
  },
  {
    ...ON_DISK_PAGE,
    id: "disk.low",
    label: "Also clean up when free space is low",
    description: "On the Disk space page too: before the disk fills up, without waiting for the next date",
    keywords: ["automatic cleanup", "cache", "storage", "full"],
  },
];

const sitesEntry = (project: { name: string; label: string }): SettingsViewEntry => ({
  kind: "view",
  view: "projects",
  project: project.name,
  elsewhere: true,
  reach: "any",
  id: "sites.page",
  label: "Browser & Sign-ins",
  description: `The browser agents use in ${project.label}, and the sites they sign in to with your passwords`,
  keywords: ["password", "sign in", "sign-ins", "login", "logins", "website", "chrome", "cookies"],
});

// Dynamically-generated rows are indexed straight from their source arrays so
// adding a shortcut or sound event automatically makes it searchable.
export const SOUND_EVENTS: {
  event: "done" | "waiting" | "error";
  label: string;
  description: string;
  keywords: string[];
}[] = [
  {
    event: "waiting",
    label: AGENT_ALERT_NAMES.agentWaiting,
    description: "Plays when an agent is waiting for you",
    keywords: ["needs approval sound"],
  },
  {
    event: "done",
    label: AGENT_ALERT_NAMES.agentDone,
    description: "Plays when an agent finishes",
    keywords: ["finished sound"],
  },
  {
    event: "error",
    label: AGENT_ALERT_NAMES.agentError,
    description: "Plays when an agent stops with an error",
    keywords: ["error sound"],
  },
];

function soundEntries(): SettingsRowEntry[] {
  return SOUND_EVENTS.map((s) => ({
    kind: "row",
    tab: "notifications",
    id: `sound.${s.event}`,
    label: s.label,
    description: s.description,
    keywords: ["sound", "audio", "notification", ...s.keywords],
    // Hidden while its Sound box in the table is off.
    parent: "notifications.channels",
    reach: "attended",
  }));
}

/** The row that will do while `id` isn't drawn. */
export function rowParent(id: string): string | undefined {
  const rows: { id: string; parent?: string }[] = [...Object.values(ROWS), ...soundEntries()];
  return rows.find((row) => row.id === id)?.parent;
}

function shortcutEntries(): SettingsRowEntry[] {
  return HOTKEYS.map((def) => ({
    kind: "row",
    tab: "shortcuts",
    id: `shortcut.${def.id}`,
    label: def.label,
    description: def.description,
    keywords: ["keyboard", "hotkey", "shortcut"],
    reach: "sameKeyboard",
  }));
}

function builtinShortcutEntries(tts: boolean): SettingsRowEntry[] {
  return builtinShortcutGroups(tts).flatMap((group) =>
    group.shortcuts.map((s): SettingsRowEntry => ({
      kind: "row",
      tab: "shortcuts",
      id: `shortcut.builtin.${s.id}`,
      label: s.label,
      description: s.description,
      keywords: ["keyboard", "hotkey", "shortcut", s.keys],
      reach: "sameKeyboard",
    })),
  );
}

const textFor = (text: RowText, names: MachineNames) => (typeof text === "string" ? text : text(names));

function namedRow({ label, description, ...row }: RowSpec, names: MachineNames): SettingsRowEntry {
  return {
    ...row,
    label: textFor(label, names),
    ...(description && { description: textFor(description, names) }),
  };
}

function rowEntries(names = machineNames()): SettingsRowEntry[] {
  const rows: RowSpec[] = Object.values(ROWS);
  return [...rows.map((row) => namedRow(row, names)), ...soundEntries(), ...shortcutEntries()];
}

export function rowReaches(id: SettingsRowId, machine: SettingsMachine): boolean {
  const row: RowSpec = ROWS[id];
  return reaches(machine, row.reach);
}

export function rowProps(
  id: SettingsRowId,
  // `names` is for a row whose text names its machine, on a page a connected
  // one has too.
  { names, ...overrides }: { description?: string; names?: MachineNames } = {},
): { id: string; label: string; description?: string } {
  const row = namedRow(ROWS[id], names ?? machineNames());
  return {
    id: row.id,
    label: row.label,
    description: overrides.description ?? row.description,
  };
}

export function buildSearchEntries(ctx: {
  experimentalTTS: boolean;
  mac?: boolean;
  machine?: SettingsMachine;
  // The project whose Browser & Sign-ins page the search leads to.
  sitesProject?: { name: string; label: string };
}): SettingsSearchEntry[] {
  const mac = ctx.mac ?? isMac;
  const machine = ctx.machine ?? LOCAL_MACHINE;
  const entries: SettingsSearchEntry[] = [
    ...rowEntries(machineNames(machine)),
    ...builtinShortcutEntries(ctx.experimentalTTS),
    ...VIEW_ENTRIES,
    ...DISK_ENTRIES,
    ...(ctx.sitesProject ? [sitesEntry(ctx.sitesProject)] : []),
  ];
  return entries.filter((e) =>
    e.kind === "row"
      ? (e.tab !== "tts" || ctx.experimentalTTS) &&
        (mac || !e.macOnly) &&
        reaches(machine, e.reach, mac)
      : reaches(machine, e.reach, mac),
  );
}

// Every word of the query has to be found in the label, description, keywords
// or (for row entries) the tab title, so "awake battery" finds Keep awake on
// battery. A word in the label counts for more; ties keep the registry's
// declaration order.
export function matchSettings(
  entries: SettingsSearchEntry[],
  query: string,
): SettingsSearchEntry[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  const scored: { entry: SettingsSearchEntry; score: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    const rest = [
      entry.description,
      ...(entry.keywords ?? []),
      entry.kind === "row" ? TAB_TITLES[entry.tab] : "",
    ]
      .join(" ")
      .toLowerCase();
    const hit = scoreText(entry.label.toLowerCase(), rest, tokens, false);
    if (hit) scored.push({ entry, score: hit.score, index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((s) => s.entry);
}
