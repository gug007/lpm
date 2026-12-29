import type { FaqItem } from "@/components/vs/faq";
import { T3_CODE_FACTS } from "@/lib/rival-facts";

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is T3 Code?",
    answer: `A free app for running coding agents, made by the people behind T3 Chat. You talk to Claude Code, Codex and others in threads, from a desktop app, a browser or a phone, while the work happens on your own computer or server. Its latest release was ${T3_CODE_FACTS.latestRelease}.`,
  },
  {
    question: "Is T3 Code free? Is lpm?",
    answer:
      "Both are free and open source under MIT. You bring your own Claude, ChatGPT or other subscription to either one, and neither adds a charge on top.",
  },
  {
    question: "Can I see the real Claude Code terminal in T3 Code?",
    answer:
      "Its docs describe threads as the way to use an agent. It also has plain terminals, so you can type claude into one. In lpm the terminal comes first, and the chat is another way to look at it.",
  },
  {
    question: "Does T3 Code start my dev servers?",
    answer:
      "You can save the command as a project action, in the app or in a t3.json file, and run it from the thread. T3 Code also lists the servers its terminals and agents have started. lpm reads the repo to find them, starts them together, and lets you restart one by itself.",
  },
  {
    question: "Can I use both on the same repo?",
    answer:
      "Yes. Each has its own list of projects, and they don't touch each other's settings. Just don't let two agents edit the same folder at once. Give one of them a worktree.",
  },
  {
    question: "Which one is better from a phone?",
    answer:
      "Both have free apps where you can read the chat, reply and use a terminal, and T3 Code has a web app too. lpm Link also lists each project's dev servers, and you can start, stop and restart them from the phone.",
  },
  {
    question: "What other apps are like T3 Code?",
    answer:
      "Conductor, Orca, Paseo and Pane all run several agents side by side. Our list of Conductor alternatives compares ten of them by system, price and phone app.",
  },
];
