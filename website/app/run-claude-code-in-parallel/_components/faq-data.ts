import { OTHER_RESUME_AGENT_NAMES, OTHER_STATUS_AGENT_NAMES, STATUS_AGENT_GAPS, STATUS_AGENT_NAMES } from "@/lib/app-facts";

export const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "How do I run multiple Claude Code sessions at once?",
    answer:
      "In lpm, press ⌘T for another terminal tab or ⌘D to split the pane (Ctrl+Shift+T and Ctrl+Shift+D on Windows and Linux), and start Claude Code in each; those sessions share the project folder. When the sessions might edit the same files, give each its own folder instead: right-click the project and choose Duplicate for full copies, or New worktree for Git worktrees on their own branches.",
  },
  {
    question: "Can two Claude Code agents work in the same folder?",
    answer:
      "Yes, as long as they touch different files. Both agents read and write the same working tree, so two edits to one file overwrite each other, and both share one branch and one running dev server. For overlapping tasks, give each agent a copy or a worktree.",
  },
  {
    question: "Should I use a copy or a Git worktree for each agent?",
    answer:
      "Use a copy (Duplicate) when the agent needs your current state: uncommitted work, .env files and installed dependencies come along, and each copy gets its own Git repository. Use a worktree when each task should end as its own branch: it starts clean from the current commit on a new lpm/<name> branch, shares your repository's history and brings your .env files, but not node_modules or uncommitted work.",
  },
  {
    question: "How do I send the same prompt to several agents?",
    answer:
      "Write the prompt in the input under the terminal, open the menu beside Send and choose Run in duplicates. Pick how many runs you want; the prompt runs in the current terminal and in fresh copies of the project, and nothing starts until you confirm. From a script, lpm duplicate -n 3 --command claude --prompt followed by your prompt starts the same prompt in three new copies.",
  },
  {
    question: "How do I know which agent needs me?",
    answer:
      `${STATUS_AGENT_NAMES} tabs show Working, Needs you, Done or Problem, and so do the rows under each project in the sidebar, with how long each state has lasted. ${STATUS_AGENT_GAPS} Click a row to open that tab. lpm also plays a sound, shows a system notification when it isn't in front, and can push to your phone through the lpm Link app.`,
  },
  {
    question: "Does running agents in parallel use more of my plan?",
    answer:
      "Yes. Each session runs on your own Claude Code or Codex sign-in and spends from the same limits; lpm hosts no model. The Usage window shows your 5-hour and weekly windows for Codex, and for Claude once you switch it on, and a sidebar meter keeps one of them in view with a marker for how far into the window you are. For Claude Code you can also pin a different account to each project.",
  },
  {
    question: "Do parallel copies get their own ports and databases?",
    answer:
      "Ports, if you turn that on; databases, no. lpm separates files, not runtime resources: by default copies and worktrees share your computer's ports, local databases and Docker. Turn on Give each copy its own ports in the Duplicate or New worktree window's Options and each copy's ports move up 100 per copy, handed to its services as PORT. If a service's declared port is already taken when you start a project, lpm shows what holds the port and, unless you chose otherwise for that service, asks before stopping it.",
  },
  {
    question: "Does it work with Codex, Gemini CLI, Cursor CLI or OpenCode?",
    answer:
      `Codex gets the same live status, alerts, resume and fork support as Claude Code. ${OTHER_STATUS_AGENT_NAMES} get live status and alerts too, though Cursor CLI asks for approval without telling lpm, so it never shows Needs you, and ${OTHER_RESUME_AGENT_NAMES} sessions resume like Claude Code's. All of them run in tabs, copies and worktrees like any terminal command.`,
  },
];
