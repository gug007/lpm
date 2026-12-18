import Link from "next/link";
import type { FaqItem } from "@/components/vs/faq";
import { WORKTREE_AGENTS_PATH } from "@/lib/links";

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Is lpm a replacement for iTerm2?",
    answer:
      "For most people, no — and it doesn't need to be. iTerm2 is a terminal emulator; lpm is a project manager that happens to have a terminal inside it. If what you want is a better emulator — triggers, smart selection, tmux control mode, the Python API — iTerm2 is the more capable tool and lpm will not match it. If what you want is to stop hand-starting six services every morning, that is the gap lpm fills.",
  },
  {
    question: "Can I keep using iTerm2 alongside lpm?",
    answer:
      "Yes, and plenty of people do. Let lpm own the project layer — which project is active, what services are running, duplicating a checkout for a second agent — and keep iTerm2 as the terminal you reach for when you want a scratch shell. They don't conflict: lpm starts and stops ordinary native processes, exactly as you would by hand. lpm has an Open in iTerm action, so the project directory is one click from your own shell.",
  },
  {
    question: "What does lpm do that iTerm2 cannot?",
    answer: (
      <>
        Three things, and not one of them is about the emulator. It writes the
        service list for you: add the folder and lpm reads package.json, a
        Procfile, a Gemfile, a compose file and the rest, then lists the
        services, with a port wherever the framework or the command names one —
        and Generate with AI hands a redraft to Claude Code, Codex, Gemini CLI or
        OpenCode. It starts every service at once and puts the
        port that service is listening on onto that service&apos;s tab. And it
        copies the project so a second agent works in a checkout of its own
        instead of overwriting the first one&apos;s files — a standalone copy
        brings your ignored files and installed packages along, while{" "}
        <Link
          href={WORKTREE_AGENTS_PATH}
          className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
        >
          a linked worktree starts from the commit and picks up your .env, but
          not your uncommitted edits or node_modules
        </Link>{" "}
        — and either way both copies talk to the same database, and answer on
        the same ports unless you give each copy its own.
      </>
    ),
    answerText:
      "Three things, and not one of them is about the emulator. It writes the service list for you: add the folder and lpm reads package.json, a Procfile, a Gemfile, a compose file and the rest, then lists the services, with a port wherever the framework or the command names one — and Generate with AI hands a redraft to Claude Code, Codex, Gemini CLI or OpenCode. It starts every service at once and puts the port that service is listening on onto that service's tab. And it copies the project so a second agent works in a checkout of its own instead of overwriting the first one's files — a standalone copy brings your ignored files and installed packages along, while a linked worktree starts from the commit and picks up your .env, but not your uncommitted edits or node_modules — and either way both copies talk to the same database, and answer on the same ports unless you give each copy its own.",
  },
  {
    question: "How does lpm compare to Warp, Ghostty, or Kitty?",
    answer:
      "Same answer as iTerm2: those are emulators, and lpm is not one. Pick whichever emulator suits you for your own shells — lpm holds the projects and the services either way.",
  },
  {
    question: "Is iTerm2 open source?",
    answer:
      "Yes. iTerm2 is free, licensed under GPL v2, and its source code is on GitHub. Most of the alternatives above are open source as well: Ghostty and WezTerm under MIT, Kitty under GPL v3, Alacritty under Apache 2.0, and Warp's client under AGPL v3 with its UI crates under MIT. lpm is MIT-licensed.",
  },
  {
    question: "Is there an iTerm2 for Windows or Linux?",
    answer:
      "No. iTerm2 is a Mac app — its current release, 3.7.10, needs macOS 13 or later. Terminals that do run elsewhere: on Windows, Microsoft's Windows Terminal, WezTerm, Warp or Alacritty; on Linux, Ghostty, Kitty, WezTerm, Warp or Alacritty. lpm also runs on Windows 11 and x86-64 Linux, in beta, so the projects come with you even when the emulator changes.",
  },
  {
    question: "Can I run lpm from the iTerm2 command line?",
    answer: (
      <>
        Yes, from an iTerm2 tab like any other shell — but the verbs split in
        two.{" "}
        <code className="font-mono text-[0.9em]">lpm start</code>,{" "}
        <code className="font-mono text-[0.9em]">lpm stop</code>,{" "}
        <code className="font-mono text-[0.9em]">lpm service web restart</code>,{" "}
        <code className="font-mono text-[0.9em]">lpm run</code> and{" "}
        <code className="font-mono text-[0.9em]">lpm duplicate</code> hand the
        work to the app, so lpm has to be open; with it closed they stop and say
        so. <code className="font-mono text-[0.9em]">lpm list</code> and{" "}
        <code className="font-mono text-[0.9em]">lpm logs</code> read your
        running services themselves, so those two answer from a cold shell.{" "}
        <code className="font-mono text-[0.9em]">lpm status</code> reports what
        your agents are doing, which only the app knows, so it needs lpm open
        too.
      </>
    ),
    answerText:
      "Yes, from an iTerm2 tab like any other shell — but the verbs split in two. lpm start, lpm stop, lpm service web restart, lpm run and lpm duplicate hand the work to the app, so lpm has to be open; with it closed they stop and say so. lpm list and lpm logs read your running services themselves, so those two answer from a cold shell. lpm status reports what your agents are doing, which only the app knows, so it needs lpm open too.",
  },
  {
    question: "Do I lose my iTerm2 profiles and keybindings?",
    answer:
      "The look comes with you; the rest does not. Settings → Terminal reads your default iTerm2 profile and, in one click, gives lpm's terminals its font, size and colors, without changing anything in iTerm2. Your keybindings, your other profiles and every other profile setting do not transfer, and that is a real cost. It is also why the recommendation here is to run both rather than switch.",
  },
];
