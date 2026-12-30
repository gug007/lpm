import type { Situation } from "@/components/vs/situation-list";

export const SITUATIONS: Situation[] = [
  {
    question: "I can't tell which agent is stuck",
    answer:
      "lpm, Orca, T3 Code, Herdr, Pane, Paseo and Warp all mark an agent that is waiting for you, if that agent reports its status. lpm shows it under the project it works on, and Pane also puts every approval in one list.",
  },
  {
    question: "I'm on Windows or Linux",
    answer:
      "Orca, T3 Code, Herdr, Pane, Paseo and Warp run on both. So does lpm, in beta. The Conductor and cmux apps need a Mac.",
  },
  {
    question: "I want to answer from my phone",
    answer:
      "lpm, Orca, T3 Code, Pane and Paseo have free phone apps with alerts. Conductor and Herdr have free ones too, but don't document alerts while the app is closed. lpm and Pane also let you approve a step from an Apple Watch.",
  },
  {
    question: "I'd rather read a chat than a terminal",
    answer:
      "T3 Code, Conductor and Paseo are built around chat. Orca, Pane and lpm let you choose between a chat and the agent's own terminal; in lpm that covers Claude Code, Codex and OpenCode 2.",
  },
  {
    question: "My agents need the dev servers running",
    answer:
      "lpm finds a project's dev servers when you add the folder and starts them together. In Conductor and Paseo you set up the run script or services yourself, and in Pane, Claude can draft the script for you.",
  },
  {
    question: "I want several tries at one task",
    answer:
      "In lpm, Run in duplicates runs one prompt 2 to 10 times at once. Each extra run gets its own copy of the project and, for Claude Code and Codex, its own model if you like. Orca has a guide to racing three agents on one task.",
  },
  {
    question: "I want agents to run in the cloud",
    answer:
      "Not lpm, which has no cloud machines. Conductor and cmux offer them on paid plans, and Warp includes limited cloud agents in its free plan.",
  },
  {
    question: "I only use Claude Code, or only Codex",
    answer:
      "You may not need another app. See what they already do, just below.",
  },
];
