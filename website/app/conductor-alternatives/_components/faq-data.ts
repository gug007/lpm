import type { FaqItem } from "@/components/vs/faq";
import {
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  NIMBALYST_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  PARADEV_FACTS,
} from "@/lib/rival-facts";

export const FAQ: FaqItem[] = [
  {
    question: "What is the best Conductor alternative?",
    answer:
      "It depends on what you miss in Conductor. For Windows or Linux, Pane, T3 Code, Paseo, Orca, Emdash Classic and Nimbalyst all run there, and lpm does in beta. If you want each copy to start its own dev servers, lpm finds them when you add the folder, while Pane and Paseo hand each copy its own ports for a script you write. For one chat view on desktop, web and phone, try T3 Code or Paseo. To stay in the terminal, Claude Squad.",
  },
  {
    question: "Is there a Conductor alternative for Windows or Linux?",
    answer: `Yes, several. Pane runs on ${PANE_FACTS.platforms}. T3 Code, Paseo, Orca, Emdash Classic and Nimbalyst run on macOS, Windows and Linux, and so does lpm, with Windows 11 and x64 Linux in beta. Paradev runs on ${PARADEV_FACTS.platforms}, and Claude Squad on macOS and Linux with tmux. Conductor is Mac only, and so is the cmux app, though cmux also makes a terminal version for Linux and Windows.`,
  },
  {
    question: "Is Conductor shutting down?",
    answer: `No. When it announced on November 4, 2026 that it was joining Meta, Conductor said its cloud would shut down within weeks. The same page now says plans have changed and Conductor is still being developed, and it shipped ${CONDUCTOR_FACTS.latestRelease}. Its changelog has the latest.`,
  },
  {
    question: "Which Conductor alternatives are open source?",
    answer: `All ten on this list. lpm, T3 Code, Orca, Paradev and Nimbalyst are MIT; Pane and Claude Squad are AGPL-3.0; Paseo and Emdash Classic are Apache-2.0; cmux is ${CMUX_FACTS.license}. Conductor has no public source.`,
  },
  {
    question: "Which ones are free?",
    answer: `All ten are free to download, and each runs the agents on your own subscriptions or API keys. Paradev costs ${PARADEV_FACTS.price}, and its cloud workspaces are ${PARADEV_FACTS.cloud}; cmux's paid plans start at ${CMUX_FACTS.cheapestPlan}. Conductor's app is free, and its cloud workspaces need one of its ${CONDUCTOR_FACTS.cloudPlans} plans.`,
  },
  {
    question: "Which alternatives have a phone app?",
    answer: `lpm (free, iPhone, iPad and Android), Pane (${PANE_FACTS.phoneApp}), Orca (${ORCA_FACTS.phoneApp}), T3 Code and Paseo (both free, iPhone, iPad and Android), Nimbalyst (${NIMBALYST_FACTS.phoneApp}), Paradev (${PARADEV_FACTS.phoneApp}) and cmux (iPhone, in beta, with the ${CMUX_FACTS.phonePlan} plan). Emdash Classic and Claude Squad list none.`,
  },
  {
    question: "Can I keep my Conductor setup script and ports?",
    answer:
      "Mostly. In lpm, Run actions become services, the setup script becomes Install dependencies plus an action, Files to copy becomes Bring ignored files, and CONDUCTOR_PORT becomes PORT once each worktree gets its own ports; the Move from Conductor guide has the steps. Pane reads conductor.json for project scripts, Paseo reads the same .worktreeinclude file and gives each service its own port, and T3 Code can run a setup action whenever it creates a worktree.",
  },
];
