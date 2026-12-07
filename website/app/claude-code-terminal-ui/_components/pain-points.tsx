import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { COPY_TEXT_PATH } from "@/lib/links";

// What people search for when the terminal gets in the way ("claude code
// scrolling", "copy paste not working", "diff viewer"), each beside what the
// chat view does about it.
const PAINS: { pain: string; terminal: string[]; fix: string; more?: { href: string; label: string } }[] = [
  {
    pain: "Scrolling back through a long session",
    terminal: ["⏺ Read(src/routes/auth.ts)", "⏺ Write(src/middleware/rateLimit.ts)", "⏺ Update(src/routes/auth.ts)  …"],
    fix: "Each finished turn folds into one line, “Worked 1m 48s · read 1 · edited 2 · ran 1”, so a two-hour session reads like a list of what got done.",
  },
  {
    pain: "Diffs scroll past, and then they're gone",
    terminal: ["⎿  Updated src/routes/auth.ts with 9 additions", "… +11 lines (ctrl+o to expand)"],
    fix: "Click any edit to open its diff, any time later. Every turn ends with the files it changed, and Review changes opens all of them.",
  },
  {
    pain: "Copying a reply brings the line breaks along",
    terminal: ["⏺ Login is now capped at 5 tries a", "  minute per IP. All 14 auth tests", "  pass."],
    fix: "Replies are text on a page: select what you need, or press Copy under the reply to take all of it.",
    more: { href: COPY_TEXT_PATH, label: "Every way to copy from Claude Code and Codex" },
  },
  {
    pain: "Long command output buries the answer",
    terminal: ["⎿  PASS src/routes/auth.test.ts", "… +36 lines (ctrl+o to expand)"],
    fix: "A command is one line, “Ran npm test · 14 passed”, with a clock and its last lines while it runs. Open it when you care.",
  },
  {
    pain: "Finding what it said an hour ago",
    terminal: ["(scroll, scroll, scroll…)"],
    fix: "Search this chat or every chat in the project, and jump straight to the turn that said it.",
  },
];

export default function PainPoints() {
  return (
    <section id="compare" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Terminal vs GUI"
          title="The terminal annoyances the chat view fixes"
          description="Claude Code and Codex are great in a terminal until a session gets long. These are the complaints people search for, and what changes in lpm."
        />
        <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {PAINS.map(({ pain, terminal, fix, more }) => (
            <li key={pain} className="grid gap-4 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-8">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{pain}</h3>
                <pre
                  aria-label="In the terminal"
                  className="mt-3 overflow-x-auto rounded-lg bg-[#161616] px-3.5 py-2.5 font-mono text-[11.5px] leading-[1.6] text-[#999999]"
                >
                  {terminal.join("\n")}
                </pre>
              </div>
              <div className="min-w-0 md:pt-0.5">
                <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                  In lpm&apos;s chat view
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300">{fix}</p>
                {more && (
                  <Link
                    href={more.href}
                    className="mt-2 inline-block text-sm font-medium text-gray-900 underline underline-offset-2 hover:text-gray-600 dark:text-white dark:hover:text-gray-300"
                  >
                    {more.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
