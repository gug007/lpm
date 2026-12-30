import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LINK } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import {
  AI_AGENTS_PATH,
  BEST_TERMINAL_MAC_PATH,
  LINUX_HOST_PATH,
  PARALLEL_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
} from "@/lib/links";

const PERSONAS = [
  {
    lead: "If you run",
    title: "several agents at once",
    body: "Give each one its own copy of the project and see at a glance which one needs you.",
    link: "Run Claude Code in parallel",
    href: PARALLEL_PATH,
  },
  {
    lead: "If your app needs",
    title: "four services to run",
    body: "Start the web app, API, worker and database with one click, and stop them with another.",
    link: "Set up services",
    href: docsPath("services"),
  },
  {
    lead: "If your agents live on",
    title: "a Mac mini or a server",
    body: "Drive them from your laptop, and answer them from your phone with the laptop shut.",
    link: "Claude Code on a remote server",
    href: LINUX_HOST_PATH,
  },
];

// Near the top, under the demo, so visitors who see themselves in one of these land
// on the page written for their setup instead of finding it in the footer.
export function Personas() {
  return (
    <section aria-labelledby="personas-heading" className="pb-4 sm:pb-8">
      <div className="mx-auto max-w-5xl px-6">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2
            id="personas-heading"
            className="text-[15px] font-semibold tracking-tight text-gray-900 dark:text-white"
          >
            Who lpm is for
          </h2>
          <span className="hidden text-[13px] text-gray-400 sm:block dark:text-gray-500">
            Pick the row that sounds like you
          </span>
        </div>
        <ul className="border-b border-gray-200 dark:border-gray-800">
          {PERSONAS.map((persona, i) => (
            <li
              key={persona.href}
              className="border-t border-gray-200 py-1.5 dark:border-gray-800"
            >
              <Link
                href={persona.href}
                className="group -mx-3 grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl px-3 py-3.5 transition-colors hover:bg-gray-50 sm:py-4 lg:grid-cols-[2.5rem_17rem_minmax(0,1fr)_auto] lg:items-center lg:gap-x-6 dark:hover:bg-white/[0.03]"
              >
                <span className="pt-0.5 font-mono text-[13px] text-gray-400 tabular-nums lg:pt-0 dark:text-gray-500">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="flex flex-col">
                  <span className="text-[13px] text-gray-500 dark:text-gray-400">
                    {persona.lead}
                  </span>
                  <span className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl dark:text-white">
                    {persona.title}
                  </span>
                </span>
                <span className="col-start-2 text-pretty text-sm leading-relaxed text-gray-600 lg:col-start-auto dark:text-gray-400">
                  {persona.body}
                </span>
                <span className="col-start-2 inline-flex items-center gap-1 pt-1 text-sm font-medium text-gray-900 lg:col-start-auto lg:justify-self-end lg:pt-0 dark:text-gray-100">
                  <span className="underline decoration-gray-300 underline-offset-4 group-hover:decoration-current dark:decoration-gray-600">
                    {persona.link}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-pretty text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          Still choosing a terminal? Read our guides to{" "}
          <Link href={AI_AGENTS_PATH} className={LINK}>
            the best terminal for Claude Code and Codex
          </Link>
          ,{" "}
          <Link href={BEST_TERMINAL_MAC_PATH} className={LINK}>
            the best terminal for Mac
          </Link>{" "}
          and{" "}
          <Link href={WINDOWS_TERMINAL_DEVELOPERS_PATH} className={LINK}>
            the best terminal for Claude Code on Windows
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
