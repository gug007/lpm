import type { FaqItem } from "@/components/vs/faq";
import { GHOSTTY_FACTS } from "@/lib/rival-facts";

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Does Ghostty work on Windows?",
    answer: `Not yet. The project says Windows support is planned, and its latest release, ${GHOSTTY_FACTS.latestRelease}, is for macOS and Linux.`,
  },
  {
    question: "Is lpm a terminal like Ghostty?",
    answer:
      "It has terminals in it, with tabs, splits, search and links you can click. It isn't trying to be the fastest or the best looking one. Its job is to start your projects and keep track of the agents working on them.",
  },
  {
    question: "Can I keep Ghostty and add lpm?",
    answer:
      "Yes, that's a good setup on a Mac. Servers and agents run in lpm, and Open in Ghostty gives you a Ghostty window in the project's folder.",
  },
  {
    question: "Will my Ghostty theme carry over?",
    answer:
      "Your font, its size and your colors do, with one click in Settings → Terminal. lpm only reads the file, so nothing in Ghostty changes. Keybindings and other options stay behind.",
  },
  {
    question: "Does Ghostty restore my tabs?",
    answer:
      "On macOS it can bring back windows, tabs and splits. The setting has no effect on Linux. Whatever was running inside them has to be started again.",
  },
  {
    question: "Which is better for Claude Code?",
    answer:
      "For one session, Ghostty is excellent. Once you have three or four, the hard part is knowing which one is waiting for you and keeping them out of each other's files. lpm marks each tab and can give every agent its own copy of the project.",
  },
  {
    question: "Are both free?",
    answer:
      "Yes. Both are under the MIT license, and neither has anything to buy. Ghostty is run as a non-profit and takes donations.",
  },
];
