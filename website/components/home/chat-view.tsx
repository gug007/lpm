"use client";

import { useRef } from "react";
import Link from "next/link";
import { useChatViewLoop } from "@/components/home/chat-view-loop";
import { ChatViewStage } from "@/components/home/chat-view-stage";
import { ChatViewSteps, type ChatViewStep } from "@/components/home/chat-view-steps";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { SectionHeader } from "@/components/section-header";
import { ShortcutLabel } from "@/components/shortcut-label";
import { CHAT_VIEW_PATH } from "@/lib/links";

const STEPS: ChatViewStep[] = [
  { title: "Ask in the terminal", body: "Claude Code runs as usual, keys and all." },
  {
    title: "Click Chat",
    body: (
      <>
        Or press <ShortcutLabel mac="⌘⇧Y" />. Nothing restarts.
      </>
    ),
  },
  { title: "Read it as a chat", body: "One line per step, diffs a click away." },
  { title: "Keep going in the chat", body: "The same session takes the next prompt." },
];

export function ChatView() {
  const figure = useRef<HTMLElement>(null);
  const loop = useChatViewLoop(figure);

  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          eyebrow="Chat view"
          title="Read Claude Code and Codex as a terminal or a chat"
          description="Same session, same tab. Flip between them with one click."
          className="mb-10 sm:mb-12"
        />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-center lg:gap-x-14">
          <figure ref={figure} className="m-0 min-w-0 lg:col-start-2 lg:row-start-1">
            <figcaption className="sr-only">
              A prompt is typed and sent to Claude Code in a terminal. The pointer clicks Chat, and the chat
              lifts off the terminal as a second layer of the same session, then settles over it. A second
              prompt is sent from the chat and answered there.
            </figcaption>
            <div aria-hidden="true">
              <ChatViewStage
                frame={loop.frame}
                ripple={loop.ripple}
                instant={loop.instant}
              />
            </div>
          </figure>
          <div className="mx-auto w-full max-w-md lg:col-start-1 lg:row-start-1 lg:mx-0 lg:max-w-none">
            <ChatViewSteps
              steps={STEPS}
              active={loop.step}
              round={loop.round}
              fillMs={loop.fillMs}
              fillRunning={loop.fillRunning}
              onPick={loop.showStep}
            />
            <div className="mt-6 flex items-center justify-center gap-3 lg:justify-start lg:pl-1">
              {!loop.reduced && <MotionToggle paused={loop.paused} onToggle={loop.togglePaused} />}
              <Link
                href={CHAT_VIEW_PATH}
                className="inline-flex min-h-11 items-center text-sm font-medium text-gray-700 underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white"
              >
                See the chat view
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
