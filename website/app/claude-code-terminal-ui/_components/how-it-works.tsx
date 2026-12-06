import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { withCode } from "@/components/with-code";
import { MOBILE_PATH } from "@/lib/links";

const CODE = "rounded bg-gray-100 px-1 py-0.5 font-mono text-[12.5px] dark:bg-white/[0.08]";

const POINTS = [
  "Type in the terminal or in the message box under the chat: both reach the same session.",
  "The chat keeps up live, even halfway through a turn.",
  "It's an ordinary session: pick it up later with `claude --resume` or `codex resume`.",
];

const VIEWS = [
  { title: "Terminal", body: "every byte, as printed" },
  { title: "Chat view", body: "the same turns, readable" },
  { title: "lpm Link", body: "the chat on your phone", href: MOBILE_PATH },
];

const BOX = "rounded-xl border border-gray-200 bg-white px-4 py-3 text-center dark:border-gray-800 dark:bg-[#151515]";

export default function HowItWorks() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto grid max-w-5xl items-center gap-12 px-6 lg:grid-cols-2">
        <div>
          <SectionHeader
            className="mb-8 lg:text-left lg:[&_p]:mx-0"
            eyebrow="How it works"
            title="Keep the terminal. Add the chat."
            description="lpm runs the real claude or codex in a terminal tab and draws the chat from the transcript that CLI already writes. Nothing to migrate, nothing to give up."
          />
          <ul className="space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-2.5 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-gray-900 dark:text-white" aria-hidden />
                <span>{withCode(point, CODE)}</span>
              </li>
            ))}
          </ul>
        </div>
        <figure aria-label="One session, three views" className="flex flex-col items-center gap-4">
          <div className={`${BOX} w-full max-w-xs`}>
            <p className="font-mono text-sm font-semibold text-gray-950 dark:text-white">claude · codex</p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">one session, your login</p>
          </div>
          <div aria-hidden className="h-6 w-px bg-gray-300 dark:bg-gray-700" />
          <ul className="grid w-full grid-cols-3 gap-3">
            {VIEWS.map(({ title, body, href }) => (
              <li key={title} className={BOX}>
                <p className="text-sm font-semibold text-gray-950 dark:text-white">{title}</p>
                <p className="mt-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400">{body}</p>
                {href && (
                  <Link
                    href={href}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-gray-700 underline-offset-2 hover:underline dark:text-gray-300"
                  >
                    Phone app
                    <ArrowRight className="h-3 w-3" aria-hidden />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  );
}
