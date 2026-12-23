import type { FaqItem } from "@/components/vs/faq";
import { WARP_FACTS } from "@/lib/rival-facts";

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Is Warp free?",
    answer: `The terminal is, and you can use your own OpenAI, Anthropic or Google key with its agent. Plans that include AI usage start at ${WARP_FACTS.cheapestPlan}. lpm has no paid plan: the agents run on whatever subscription or key you already use with them.`,
  },
  {
    question: "Is Warp open source?",
    answer:
      "Yes. Warp opened its client in April 2026 under AGPL-3.0, with its interface crates under MIT. lpm is MIT throughout, phone app included.",
  },
  {
    question: "Is there a Warp alternative for Windows?",
    answer:
      "For a plain terminal, Windows Terminal comes from Microsoft and WezTerm works on every system. lpm runs on Windows 11 x64, in beta. It needs Git for Windows, and it can run a project that lives in WSL. If your PC has an ARM chip, Warp has a build for it and lpm doesn't.",
  },
  {
    question: "Is there a Warp alternative for Linux?",
    answer:
      "Ghostty, Kitty and WezTerm are the usual terminals to try. lpm comes as a .deb, .rpm or AppImage for x86-64, in beta, and you can also install it on a server and work on it from your laptop.",
  },
  {
    question: "Can I run Claude Code or Codex in both?",
    answer:
      "Yes. They're ordinary command-line programs, so the same install and the same sign-in work in a Warp tab and in an lpm tab.",
  },
  {
    question: "Can I open an lpm project in Warp?",
    answer:
      "Yes, on a Mac. Open in, on the project, lists Warp, and it opens a Warp window in that folder. Your servers keep running in lpm while you type there.",
  },
  {
    question: "Does lpm have blocks, like Warp?",
    answer:
      "No. A shell in lpm looks the way your shell always has. For Claude Code, Codex and OpenCode, the Chat button shows the session as a conversation, where each answer, code block and command can be copied by itself.",
  },
  {
    question: "What happens to my Tab Configs?",
    answer:
      "They stay in Warp. Add the same folder to lpm and most of what they start is found for you. For anything it misses, paste the command from the file into a new service.",
  },
];
