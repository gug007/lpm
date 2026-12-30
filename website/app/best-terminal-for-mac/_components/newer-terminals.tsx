import Link from "next/link";
import { LINK, P } from "@/components/prose";
import { vsPath } from "@/lib/links";

const NAME = "font-semibold text-gray-900 dark:text-white";

export default function NewerTerminals() {
  return (
    <div className="mx-auto mt-10 max-w-3xl">
      <h3 className="text-base font-semibold tracking-tight text-gray-900 dark:text-white">
        Two newer ones that aren&apos;t in the table
      </h3>
      <ul className={`mt-3 space-y-3 ${P}`}>
        <li>
          <a
            href="https://www.superlogical.com/rex"
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            Rex
          </a>
          , by Superlogical, opened to everyone in December 2026. It&apos;s
          free, its tabs show whether Claude Code or Codex is working, waiting
          for you or finished, and you can pick up the same session on another
          device. It needs macOS 15 or later and isn&apos;t open source.
        </li>
        <li>
          <span className={NAME}>cmux</span> is a Ghostty-based terminal made
          for coding agents, with vertical tabs and a ring around the pane that
          needs you. The Mac app is free and open source, for macOS 14 or later.
          Here is{" "}
          <Link href={vsPath("cmux")} className={LINK}>
            lpm and cmux compared
          </Link>
          .
        </li>
      </ul>
    </div>
  );
}
