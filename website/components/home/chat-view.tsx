import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { CHAT_VIEW_PATH } from "@/lib/links";
import { ChatViewChat } from "./chat-view-chat";
import { ChatViewTerminal } from "./chat-view-terminal";

const VIEWS = [
  {
    title: "Terminal",
    body: "Exactly what Claude Code prints, keys and all.",
    art: <ChatViewTerminal />,
  },
  {
    title: "Chat",
    body: "One line per step, diffs a click away, Copy under every reply.",
    art: <ChatViewChat />,
  },
];

export function ChatView() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          eyebrow="Chat view"
          title="Read Claude Code and Codex as a terminal or a chat"
          description="Same session, same tab. Flip between them with one click."
          className="mb-8 sm:mb-10"
        />
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-6">
          {VIEWS.map(({ title, body, art }) => (
            <figure key={title} className="m-0 min-w-0">
              {art}
              <figcaption className="mt-3.5">
                <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
                  {title}
                </span>
                <span className="mt-1 block text-sm leading-snug text-gray-600 dark:text-gray-400">
                  {body}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-6 text-center text-sm">
          <Link
            href={CHAT_VIEW_PATH}
            className="inline-flex min-h-11 items-center font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
          >
            See the chat view
          </Link>
        </p>
      </div>
    </section>
  );
}
