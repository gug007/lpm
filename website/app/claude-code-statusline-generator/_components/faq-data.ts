import { listNames } from "@/lib/app-facts";
import { CODEX_DEFAULT, CODEX_ITEMS, CODEX_VERSION } from "./codex-items";

export const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "How do I add a status line to Claude Code?",
    answer:
      'Save a script that reads the session JSON Claude Code sends on stdin and prints a line, make it executable, and point the statusLine setting in ~/.claude/settings.json at it: {"type": "command", "command": "~/.claude/statusline.sh"}. The generator on this page writes the script and gives you a command that adds the setting and keeps your others. Claude Code runs the script after each new message and a few other events, at most every 300 ms. You can also type /statusline in Claude Code, followed by what you want, and it writes one for you.',
  },
  {
    question: "What can a Claude Code status line show?",
    answer:
      "Anything in the JSON Claude Code sends: the model, the working and project folders, context window used and left, session cost, time and lines changed, effort level, version, the open pull request, and 5-hour and weekly usage with the time each resets. Your script can add more on its own, such as the Git branch, which this generator reads with git.",
  },
  {
    question: "Why don't 5-hour and weekly usage or reset times show up?",
    answer:
      "Claude Code only sends rate_limits to claude.ai Pro, Max and Ultra subscribers, and only after the first response in a session. Each window can also be missing on its own. The generated script leaves out any item without a value, so these appear once Claude Code reports them.",
  },
  {
    question: "Why is my Claude Code status line blank?",
    answer:
      "The line goes blank unless the script prints to stdout and exits with code 0. Check that the script is executable (chmod +x ~/.claude/statusline.sh), that jq is installed (jq --version), and that the path in settings.json is right. Then run the sample-data test from the setup steps to see what it prints. The status line also stays blank until you accept the workspace trust prompt, and claude --debug shows what the script writes to stderr.",
  },
  {
    question: "Does it work on Windows?",
    answer:
      "Yes, with Git Bash. Claude Code runs status line commands through Git Bash when it's installed, and otherwise through PowerShell. This script is for bash, so install Git for Windows and jq (winget install jqlang.jq), and use forward slashes in any path you put in settings.json.",
  },
  {
    question: "How do I change the Codex status line?",
    answer:
      `Type /statusline in Codex, toggle and reorder items, and confirm. Codex saves your choice as tui.status_line in ~/.codex/config.toml. Or paste the lines from this page's Codex tab under [tui]. With no setting, Codex shows ${listNames(CODEX_DEFAULT)}. Set status_line_use_colors = false to turn off its theme colors.`,
  },
  {
    question: "Which items can the Codex status line show?",
    answer:
      `${CODEX_ITEMS.length} as of Codex ${CODEX_VERSION} (December 2026), in four groups: model, project and Git, context and limits, and session. Codex leaves out an item it can't fill, such as Git items outside a repository or limits before the API reports them. Thread credits, thread cost and the workspace headline only appear in Enterprise workspaces.`,
  },
  {
    question: "Do I need lpm to use this generator?",
    answer:
      "No. The generator runs in your browser, and the script doesn't use lpm. lpm is a free, open-source desktop app with a statusline editor in Settings → Agents. It writes the same Claude Code and Codex settings for you, with a live preview, and keeps your limits in its sidebar.",
  },
];
