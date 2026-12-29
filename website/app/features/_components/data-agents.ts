import { AtSign, BellRing, Bot, MessageSquareText, Radio, Slash } from "lucide-react";
import { OTHER_STATUS_AGENT_NAMES, RESUME_AGENT_NAMES, STATUS_AGENT_GAPS, STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { docsPath } from "@/lib/docs-path";
import {
  AI_AGENTS_PATH,
  COPY_TEXT_PATH,
  PROJECT_SIDEBAR_PATH,
  VOICETOTEXT_URL,
  lessonPath,
} from "@/lib/links";
import type { FeatureArea } from "./feature-types";

export const AGENTS_AREA: FeatureArea = {
  id: "agents",
  title: "A terminal built for Claude Code and Codex",
  description:
    `Every project gets its own terminals next to its services. Claude Code and Codex get live status, alerts, and session tools; ${OTHER_STATUS_AGENT_NAMES} get live status and alerts; Gemini CLI and OpenCode launch with one click too.`,
  highlights: [
    {
      icon: Bot,
      title: "One-click agent launchers",
      body: "A fresh install adds Claude and Codex buttons to every project, and lpm suggests Claude Code, Codex, Gemini CLI, or OpenCode launchers for the CLIs you have. Any other command can be a button too.",
      note: "You install and sign in to the agent CLIs yourself.",
      href: AI_AGENTS_PATH,
      linkLabel: "lpm for AI agents",
    },
    {
      icon: Radio,
      title: "Live agent status",
      body: `Each ${STATUS_AGENT_NAMES} tab shows whether it's Working, Needs you, Done, or Problem. ${STATUS_AGENT_GAPS} The sidebar lists every session under its project with a running timer; click one to open its tab.`,
      scope: "claude-codex",
      href: PROJECT_SIDEBAR_PATH,
      linkLabel: "Status in the sidebar",
    },
    {
      icon: BellRing,
      title: "Alerts when an agent needs you",
      body: "Pick a chime, a system sound, or your own audio file for when an agent is done, wants approval, or fails, plus a system notification whenever lpm is in the background.",
      note: "On Linux, sounds need a sound player and banners need your desktop's notification service.",
      scope: "claude-codex",
    },
  ],
  features: [
    {
      title: "Terminal tabs per project",
      body: "New tabs open in the project folder with your login shell (Git Bash on Windows), right next to the project's service output.",
      keys: ["⌘T", "⌘W"],
    },
    {
      title: "Split panes",
      body: "Split right or down, drag a tab into another pane or onto a pane's edge to split it there, step between panes from the keyboard, and let one pane fill the window. Each project remembers its layout.",
      keys: ["⌘D", "⌘⇧D"],
    },
    {
      title: "Resume past sessions",
      body: `Browse every ${RESUME_AGENT_NAMES} conversation for a project, including ones started outside lpm, search them, and reopen one in a new tab.`,
    },
    {
      title: "Session restore",
      body: "Reopen lpm and your tabs and splits come back. Claude Code and Codex tabs pick up their conversation, and button tabs re-run their command.",
      note: "Plain shells start fresh.",
    },
    {
      title: "Fork a conversation",
      body: "Branch an agent conversation into a new tab, or into a fresh copy of the whole project, and keep the original as it was.",
      scope: "claude-codex",
    },
    {
      title: "Tabs that keep up",
      body: "Claude Code and Codex tabs take the conversation's title. Rename any tab, give it an emoji, pin it so it can't be closed by accident, or undo an accidental close within a few seconds.",
    },
    {
      title: "Find and filter output",
      body: "Search a terminal or service log, or filter it down to only the matching lines, with a match count.",
      keys: ["⌘F"],
    },
    {
      title: "Smart copy, clickable paths",
      body: "Copying rejoins wrapped lines and strips the margins agents draw. File paths, including path:line:col, open at that line, and URLs open in your browser.",
      href: COPY_TEXT_PATH,
      linkLabel: "Copying from Claude Code and Codex",
    },
    {
      title: "Clipboard from terminal apps",
      body: "When a program in the terminal copies text, such as Claude Code copying its own selection, it lands in your system clipboard.",
    },
    {
      title: "Paste screenshots for agents",
      body: "Paste an image or drop files on a terminal and lpm types the file path for the agent to read. On SSH hosts and other paired computers, files are uploaded first.",
    },
    {
      title: "Images and speech from agents",
      body: "Claude Code and Codex can make images with Nano Banana or GPT Image, and speech audio, using the keys you save in lpm. Each one waits for your approval, which you can also give from your phone, and an image opens in lpm with the model, cost, and prompt it was made with.",
      since: "0.7.64",
      href: lessonPath("claude-code-codex-nano-banana-images"),
      linkLabel: "Watch the images lesson",
    },
    {
      title: "Talk: one sentence to an agent",
      body: "Press Talk at the bottom of the sidebar and say or type what to do: which project, whether you want a copy, and the task. lpm shows a three-line plan you can change, and Approve makes the duplicate or worktree and starts the agent in it with the task, while you stay where you are. lpm Link has the same button on your phone and on Apple Watch.",
      note: "Talking uses the separate, free VoiceToText Mac app. On Windows and Linux, type the sentence.",
      href: lessonPath("talk-start-agent"),
      linkLabel: "Watch the Talk lesson",
    },
    {
      title: "To-dos for later",
      body: "Choose Save as to-do in the composer's Send menu to keep a prompt for later instead of sending it, or add one on the To-dos page and type @ to pick its project. Every project's to-dos sit on one page under Needs your review, Up next and Later, in the order you drag them. Run one with Claude Code or Codex and lpm opens a new tab named after it and sends the prompt, or pick several and run each in its own duplicate. When the agent's turn ends, the to-do waits for your review.",
      since: "0.7.71",
      href: lessonPath("todos"),
      linkLabel: "Watch the To-dos lesson",
    },
    {
      title: "Chat view for agent tabs",
      body: "Click Chat at the right of the tab bar to read a Claude Code, Codex or OpenCode 2 tab as a conversation instead of a terminal. It's the same session, even mid-turn: each read, search, edit and command is one short line you can open to see its diff or output, a finished turn shows how long it worked and every file it changed, and when Claude Code or Codex asks a question its answers are buttons. Send the next prompt from the message box below. lpm Link has the same switch on your phone.",
      keys: ["⌘⇧Y"],
      since: "0.7.72",
      href: lessonPath("chat-mode"),
      linkLabel: "Watch the chat mode lesson",
    },
    {
      title: "Standalone terminals",
      body: "Quick shells that aren't tied to a project, with the same tabs, splits, composer, and agent status.",
    },
    {
      title: "Detached windows",
      body: "Pop a project into its own window. Services stream in both windows, while each terminal is live in one at a time and Take control moves it. Detached windows reopen where you left them.",
    },
    {
      title: "Browser tab",
      body: "A lightweight web tab next to your terminals, with its own URL field and back, forward, and reload buttons.",
      note: "On Linux, the address opens in your default browser instead.",
      href: docsPath("browser-tab"),
      linkLabel: "Read about the browser tab",
    },
    {
      title: "Keep awake",
      body: "Keep the computer from sleeping while agents work, for a set time or until a time of day, or until you turn it off, with the screen on too if you like and a heads-up 5 minutes before it can sleep. Set it from the footer, from lpm Link, or with lpm awake.",
      note: "On battery it lets go at a level you pick.",
      since: "0.7.48",
    },
    {
      title: "Themes and fonts",
      body: "Eight terminal color themes, any monospace font you have installed, sizes from 8 to 24, and adjustable line height. Or take the font, size and colors from Ghostty, iTerm2, Kitty, Alacritty or Windows Terminal in one click.",
      keys: ["⌘+", "⌘−"],
    },
  ],
};

export const COMPOSER_AREA: FeatureArea = {
  id: "composer",
  title: "Write prompts in an editor, not a shell prompt",
  description:
    "A multi-line composer sits under every terminal and works with any CLI. Slash commands, model switching, and copying answers are for Claude Code and Codex.",
  highlights: [
    {
      icon: MessageSquareText,
      title: "A composer under every terminal",
      body: "Write with normal text editing and undo, press Enter to send and Shift+Enter for a new line. Hide it and the terminal takes the full height, with a button in the footer to bring it back.",
      keys: ["⌘I"],
    },
    {
      icon: AtSign,
      title: "@ mentions",
      body: "Reference files, folders, changed files, branches, other projects and their copies, another tab's output, a running service's logs, or saved memory sessions.",
    },
    {
      icon: Slash,
      title: "Slash commands with hints",
      body: "Type / to see the agent's commands, your custom commands, and skills, with the expected argument shown as a gray hint once you pick one.",
      scope: "claude-codex",
    },
  ],
  features: [
    {
      title: "Images and files",
      body: "Paste screenshots or drop files into the composer. They show as thumbnails you can preview, and become file paths the agent can read.",
    },
    {
      title: "Switch model and effort",
      body: "Move a running session to another model or reasoning effort from the menu next to Send, without restarting it.",
      scope: "claude-codex",
    },
    {
      title: "Switch the agent's mode",
      body: "Press Shift+Tab in the composer to switch the agent's mode, plan or accept edits, as you would in its own CLI.",
      keys: ["⇧⇥"],
      since: "0.7.67",
    },
    {
      title: "Refine with AI",
      body: "Rewrite a prompt before sending: improve it, make it concise, fix grammar, add acceptance criteria, plan first, or use your own rewrites, with up to five versions to pick from.",
      note: "Runs through your own agent CLI and plan.",
    },
    {
      title: "Copy the last answer",
      body: "Copy the agent's last answer as clean text straight from the conversation, tables and markdown intact, or pick one of the 20 most recent.",
      scope: "claude-codex",
    },
    {
      title: "Prompt tabs and drafts",
      body: "Keep several drafts per terminal as prompt tabs. Unsent text survives quitting, and Save as draft files a prompt away for later.",
      keys: ["⌘⇧T", "⌘⇧W"],
    },
    {
      title: "History and favorites",
      body: "Press ↑ to recall earlier prompts, or search past prompts across projects, star favorites, and file them into folders.",
      keys: ["↑"],
    },
    {
      title: "Send later",
      body: "Pick a moment on a timeline, today or later, and the prompt goes out then. The tab shows what's waiting.",
      keys: ["⌥↩"],
    },
    {
      title: "Send when done",
      body: "Queue a prompt while the agent is still working: it waits for the agent to finish its turn, then sends.",
      keys: ["⌥⇧↩"],
      since: "0.7.42",
    },
    {
      title: "Send to another tab",
      body: "Send what you're writing to any other open tab, even one on a paired computer, to run right away or wait in that tab's composer.",
    },
    {
      title: "Voice dictation",
      body: "On macOS, tap the mic to dictate a prompt instead of typing it.",
      note: "Uses the separate, free VoiceToText Mac app. Not available on Windows or Linux.",
      href: VOICETOTEXT_URL,
      linkLabel: "Get VoiceToText",
    },
    {
      title: "Video answers",
      body: "Turn on Video in the composer and ask as usual: the agent answers with a short narrated video instead of text, and it plays right in lpm. Preview the narrator's voice before you pick it.",
      note: "Needs a one-time setup the first time you turn it on.",
      since: "0.7.63",
      href: lessonPath("claude-code-codex-video-answers"),
      linkLabel: "Watch the video answers lesson",
    },
    {
      title: "Your toolbar, your way",
      body: "Choose which composer tools sit on the toolbar and which live in the More menu, or reset to the default.",
    },
  ],
};
