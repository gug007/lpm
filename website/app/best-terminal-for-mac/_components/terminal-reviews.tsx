import Link from "next/link";
import { MUTED_LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { NameLink } from "@/components/vs/name-link";
import { AI_AGENTS_PATH } from "@/lib/links";
import { TERMINALS } from "./terminals-data";

export default function TerminalReviews() {
  return (
    <section id="reviews" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="One by one"
          title="What each terminal does well, and who should skip it"
          description="You can install several and keep the one you reach for. They don't get in each other's way."
          className="mb-10"
        />

        <ul className="grid gap-4 md:grid-cols-2">
          {TERMINALS.map(({ name, bestFor, why, notFor, site, compareHref }) => (
            <li
              key={name}
              className="rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <h3 className="font-semibold text-gray-900 dark:text-white">
                {name}
              </h3>
              <p className="mt-1 text-sm font-medium text-gray-700 dark:text-gray-300">
                {bestFor}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {why}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                <span className="font-medium text-gray-900 dark:text-gray-200">
                  Skip it if{" "}
                </span>
                {notFor}
              </p>
              {site && (
                <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm font-medium text-gray-900 *:py-0.5 dark:text-gray-100">
                  <NameLink href={site.href}>{site.label}</NameLink>
                  {compareHref && (
                    <Link
                      href={compareHref}
                      className={`text-gray-600 dark:text-gray-400 ${MUTED_LINK}`}
                    >
                      lpm and {name} compared
                    </Link>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>

        <p className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          If coding agents are the reason you&apos;re looking, read{" "}
          <Link href={AI_AGENTS_PATH} className={MUTED_LINK}>
            the best terminal for Claude Code and Codex
          </Link>{" "}
          next.
        </p>
      </div>
    </section>
  );
}
