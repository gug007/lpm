import {
  Code,
  Copy,
  FileText,
  History,
  ImageIcon,
  ListChecks,
  MessageSquare,
  SquareTerminal,
  TextCursor,
  type LucideIcon,
} from "lucide-react";
import { SectionHeader } from "@/components/section-header";

const WAYS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Copy,
    title: "Copy under every reply",
    body: "Takes the whole answer as plain text: each paragraph in one piece, no ⏺, no indent.",
  },
  {
    icon: FileText,
    title: "Copy as Markdown",
    body: "From ⋯ or a right-click: the reply as the agent wrote it, headings, lists and code fences included. Ready for a doc, an issue or a PR.",
  },
  {
    icon: Code,
    title: "Copy on every code block",
    body: "Each block names its language and has Copy at the right. A shell block also gets Run in terminal, which types it at a prompt for you.",
  },
  {
    icon: TextCursor,
    title: "Select any words",
    body: "The chat is text on a page. Drag over a sentence and copy it, with no modifier key and no stray spaces.",
  },
  {
    icon: SquareTerminal,
    title: "Copy what the agent did",
    body: "Right-click a step: Copy command for a command it ran, Copy path for a file it read or edited, Copy link for a page it opened.",
  },
  {
    icon: MessageSquare,
    title: "Copy your own prompt",
    body: "Right-click a prompt you sent to copy it, or to edit it and send it again.",
  },
  {
    icon: ListChecks,
    title: "Copy a plan",
    body: "A plan the agent proposes has a Copy button of its own, so it can go straight into a ticket.",
  },
  {
    icon: ImageIcon,
    title: "Copy a picture",
    body: "Screenshots and images in the chat have Copy image, and Copy path for the file.",
  },
  {
    icon: History,
    title: "Any reply, not just the last",
    body: "Scroll back to what it said an hour ago and copy that. With /copy you'd count back from the newest reply to reach it.",
  },
];

export default function WaysToCopy() {
  return (
    <section id="ways" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="In lpm's chat view"
          title="Every way to copy from Claude Code and Codex"
          description="Everything in the chat can be copied: a whole reply, one code block, one command, one sentence."
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WAYS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-700 dark:bg-white/[0.06] dark:text-gray-300">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <h3 className="mt-4 text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
