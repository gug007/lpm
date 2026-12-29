import type { FaqItem } from "@/components/vs/faq";

export const FAQ: FaqItem[] = [
  {
    question: "What is the best app to run multiple Claude Code agents?",
    answer:
      "It depends on what slows you down. If you lose track of who is waiting and also need dev servers running, try lpm, which is ours. For one chat inbox on desktop, web and phone, T3 Code. To hand agents jobs from Slack, Linear or GitHub, Orca. On Windows with WSL, Pane. For agents spread over several computers, Paseo or Herdr. To stay in the terminal with tmux, Claude Squad.",
  },
  {
    question: "Do I need an app, or can Claude Code and Codex manage several agents themselves?",
    answer:
      "Try what you have first. Claude Code lists its background sessions with claude agents, and the Claude desktop app runs several side by side. Codex has codex agents in the terminal and parallel chats in the ChatGPT desktop app. Another app starts to help when you use both and want them in one list, or want something the built-in tools don't do.",
  },
  {
    question: "Can I run Claude Code and Codex in the same app?",
    answer:
      "Yes, all ten apps here run both. The makers' own apps are built around their own agent: in Claude Code's agent view the workers are Claude sessions, and OpenAI's docs don't describe running Claude Code in the ChatGPT app. If you only want Codex to review something now and then, OpenAI also has a plugin that lets Claude Code hand it reviews and tasks.",
  },
  {
    question: "Which app shows which agent is stuck or waiting for me?",
    answer:
      "lpm, Orca, T3 Code, Herdr, Pane, Paseo and Warp document a separate state for an agent that needs you, Conductor marks sessions that need input, and cmux puts a ring on the pane and can show blocked in its sidebar. In lpm, Claude Code, Codex, OpenCode and omp report Working, Needs you, Done and Problem. Gemini CLI doesn't report problems, and Cursor CLI doesn't say when it is waiting. Claude Squad's README doesn't describe alerts.",
  },
  {
    question: "Which apps keep agents from overwriting each other's files?",
    answer:
      "Orca, Conductor, Pane and Claude Squad give every task its own Git worktree automatically. In lpm, T3 Code, Paseo and Herdr you choose it, and lpm can also make a full copy of the project with its uncommitted work and node_modules. In Warp and cmux you set the worktree up yourself. Agents that share one folder can overwrite each other in any of them.",
  },
  {
    question: "Should I pick a chat app or a terminal app for coding agents?",
    answer:
      "A chat is easier to read and to answer. The agent's own terminal shows everything it can do, including commands that came out this week. T3 Code, Conductor and Paseo lead with chat. Herdr, Warp and Claude Squad show the terminal. lpm opens the terminal and can show the same Claude Code, Codex or OpenCode 2 session as a chat.",
  },
  {
    question: "Do my agents keep running when my laptop sleeps?",
    answer:
      "Not the ones running on that laptop, whichever app you use. For long jobs, run them on a computer that stays on: lpm, Orca, T3 Code, cmux, Herdr, Pane and Paseo can all run agents on another computer you own. Conductor and cmux also offer cloud machines on paid plans, and Warp includes limited cloud agents in its free plan.",
  },
  {
    question: "Can one agent start and manage the others?",
    answer:
      "In some apps, yes. Conductor has a long-running chat, also called a Conductor, that runs other agents. In Pane, a Session is a chat with a lead agent that starts the rest, and in T3 Code, Orca and Paseo agents can start other agents. In lpm, an agent can use the lpm command, which you install from Settings, to copy the project and start an agent with a prompt in each copy.",
  },
];
