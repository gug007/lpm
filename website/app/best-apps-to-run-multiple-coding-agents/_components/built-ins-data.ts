export type BuiltIn = {
  name: string;
  href: string;
  what: string;
  stopsAt: string;
};

export const BUILT_INS: BuiltIn[] = [
  {
    name: "Claude Code's agent view",
    href: "https://code.claude.com/docs/en/agent-view",
    what: "The command claude agents opens one screen with your background Claude Code sessions from every project, including the ones that need your input. You can reply without opening the whole conversation.",
    stopsAt:
      "It lists only Claude sessions, leaves out ones open in other terminals until you move them to the background, and is still a research preview.",
  },
  {
    name: "The Claude desktop app",
    href: "https://code.claude.com/docs/en/desktop",
    what: "The Code tab runs several Claude sessions side by side on macOS, Windows and Linux (beta). It can start your dev server and show your app next to the chat, and you can continue a session from your phone.",
    stopsAt:
      "Every session is Claude, and they all work in your project folder unless you turn on Worktree.",
  },
  {
    name: "Codex in the ChatGPT desktop app",
    href: "https://learn.chatgpt.com/docs/app",
    what: "Runs Codex chats in parallel, each in its own worktree if you choose, and can notify you when one finishes or needs permission.",
    stopsAt:
      "OpenAI's docs describe importing your Claude Code setup and recent chats, but not running Claude Code there.",
  },
  {
    name: "Codex in the terminal",
    href: "https://learn.chatgpt.com/docs/developer-commands?surface=cli",
    what: "The command codex agents opens a list of your Codex chats, where you can filter them by status and start new ones in a worktree.",
    stopsAt:
      "It is made for Codex. OpenAI's docs don't describe adding other agents to the list.",
  },
];
