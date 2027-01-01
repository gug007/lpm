import Link from "next/link";
import { ArrowRight, ArrowUpRight, Code2, SlidersHorizontal } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { withCode } from "@/components/with-code";
import { statuslineGeneratorPath } from "@/lib/links";
import { ConfigSnippet } from "./config-snippet";
import {
  CLAUDE_STATUSLINE_DOCS,
  CODEX_SLASH_STATUSLINE_DOCS,
} from "./statusline-copy";

const CODE =
  "rounded bg-gray-100 px-1 py-0.5 font-mono text-[12.5px] text-gray-800 dark:bg-white/[0.06] dark:text-gray-200";

const GENERATOR_LINK =
  "mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 transition-colors hover:border-gray-400 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 sm:min-h-10 sm:self-start dark:border-gray-700 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:text-white dark:focus-visible:ring-white";

const DOCS_LINK =
  "mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gray-800 transition hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:text-gray-200 dark:hover:text-white dark:focus-visible:ring-white";

const AGENTS = [
  {
    name: "Codex CLI",
    icon: SlidersHorizontal,
    tone: "border-[#10A37F]/25",
    chip: "bg-[#10A37F]/12 text-[#10A37F]",
    steps: [
      "Type `/statusline` in Codex, pick and reorder the items, then confirm. Codex saves the line to `tui.status_line` in `~/.codex/config.toml`.",
      "Or write the same setting yourself:",
    ],
    file: "~/.codex/config.toml",
    snippet: `[tui]
status_line = [
  "model-with-reasoning",
  "context-remaining",
  "five-hour-limit",
  "weekly-limit",
  "git-branch",
]
status_line_use_colors = true`,
    generator: { href: statuslineGeneratorPath("codex"), label: "Pick items and copy the lines" },
    note: "`status_line = []` hides the line. To change it for this session only, list items after the command, as in `/statusline model git-branch`, or hide them with `/statusline --clear`.",
    docs: { href: CODEX_SLASH_STATUSLINE_DOCS, label: "Codex /statusline docs" },
  },
  {
    name: "Claude Code",
    icon: Code2,
    tone: "border-[#D97757]/25",
    chip: "bg-[#D97757]/12 text-[#D97757]",
    steps: [
      "Type `/statusline` and say what you want, as in `/statusline show model name and context percentage with a progress bar`. Claude Code writes a script in `~/.claude/` and adds it to your settings.",
      "Or point `statusLine` in `~/.claude/settings.json` at a script of your own. It gets the session as JSON and prints the line:",
    ],
    file: "~/.claude/settings.json",
    snippet: `{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh"
  }
}`,
    generator: { href: statuslineGeneratorPath("claude"), label: "Build the script in your browser" },
    note: "`/statusline clear` removes it.",
    docs: { href: CLAUDE_STATUSLINE_DOCS, label: "Claude Code statusline docs" },
  },
];

export default function QuickAnswer() {
  return (
    <section id="setup" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Quick answer"
          title="How to set up the Codex statusline"
          description="Codex and Claude Code both have a /statusline command. Here is what it does in each, the setting it writes, and the same change in lpm."
        />

        <div className="grid gap-5 md:grid-cols-2">
          {AGENTS.map(({ name, icon: Icon, tone, chip, steps, file, snippet, generator, note, docs }) => (
            <article
              key={name}
              className={`flex min-w-0 flex-col rounded-3xl border bg-white p-6 shadow-sm dark:bg-[#151515] sm:p-7 ${tone}`}
            >
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${chip}`}>
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <h3 className="text-lg font-bold text-gray-950 dark:text-white">{name}</h3>
              </div>
              <ol className="mt-5 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {steps.map((step, i) => (
                  <li key={step}>
                    {i + 1}. {withCode(step, CODE)}
                  </li>
                ))}
              </ol>
              <ConfigSnippet file={file}>{snippet}</ConfigSnippet>
              <Link href={generator.href} className={GENERATOR_LINK}>
                {generator.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <p className="mt-3 flex-1 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
                {withCode(note, CODE)}
              </p>
              <a href={docs.href} target="_blank" rel="noopener noreferrer" className={DOCS_LINK}>
                {docs.label}
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </a>
            </article>
          ))}
        </div>

        <div className="mt-5 rounded-3xl border border-gray-200 bg-gray-50/70 p-6 dark:border-gray-800 dark:bg-white/[0.02] sm:p-7">
          <h3 className="text-lg font-bold text-gray-950 dark:text-white">
            In lpm, without config files
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600 dark:text-gray-400">
            Open Settings → Agents and click Customize… beside Codex status line
            or Claude Code status line. Pick a preset, add, remove and reorder
            items, and lpm saves each change for you, to the same{" "}
            {withCode("`tui.status_line`", CODE)} for Codex. The next Codex
            session shows it, and a Claude Code session that is already running
            picks it up within seconds.
          </p>
          <a href="#preview" className={DOCS_LINK}>
            Try the editor
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}
