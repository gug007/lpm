import Link from "next/link";
import type { ReactNode } from "react";
import { CommandBlock } from "@/components/command-block";
import { SectionHeader } from "@/components/section-header";
import { lessonPath } from "@/lib/links";

const LINK =
  "font-medium text-gray-700 underline decoration-gray-300 underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:decoration-gray-600 dark:hover:text-white";

type Step = { text: ReactNode; command?: string };

type Way = {
  name: string;
  steps: Step[];
  note: ReactNode;
};

const WAYS: Way[] = [
  {
    name: "In Claude Code alone",
    steps: [
      {
        text: "Add an alias for the second account to ~/.zshrc or ~/.bashrc:",
        command: "alias claude-work='CLAUDE_CONFIG_DIR=~/.claude-work claude'",
      },
      {
        text: "Open a new terminal, run claude-work and sign in once. Plain claude stays on your main account.",
      },
      {
        text: "On Windows, in PowerShell, for that window only:",
        command: '$env:CLAUDE_CONFIG_DIR = "$HOME\\.claude-work"; claude',
      },
    ],
    note: "Each folder keeps its own settings, skills, plugins and history, and a project's own settings can't choose the folder, so the account follows the terminal you start Claude in.",
  },
  {
    name: "With lpm",
    steps: [
      {
        text: "In Settings, under Accounts & usage, click Add… next to “Add a Claude account”, then Add and sign in. You sign in once.",
      },
      {
        text: "Open a project's menu in the sidebar, then More, then Claude account, and pick it. Every terminal in that project starts Claude on that account.",
      },
      {
        text: "Running low mid-task? Right-click the Claude tab, open Claude account and pick another. The conversation carries on there.",
      },
    ],
    note: (
      <>
        Your settings, CLAUDE.md, skills, subagents, commands and plugins come
        along to every account. Using Claude in Chrome too?{" "}
        <Link href={lessonPath("two-claude-accounts-chrome")} className={LINK}>
          Give each account its own Chrome profile
        </Link>
        .
      </>
    ),
  },
];

export default function QuickAnswer() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="Short answer"
          title="Can I use two Claude Code accounts at the same time?"
          description="Yes. Claude Code keeps one login per config folder, so each account needs a folder of its own. Anthropic documents the CLAUDE_CONFIG_DIR way; lpm does the same for you, per project."
        />
        <div className="grid gap-6 md:grid-cols-2">
          {WAYS.map(({ name, steps, note }) => (
            <div
              key={name}
              className="min-w-0 rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                {name}
              </h3>
              <ol className="mt-4 space-y-4">
                {steps.map(({ text, command }, i) => (
                  <li key={i}>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                      {i + 1}. {text}
                    </p>
                    {command && (
                      <CommandBlock className="mt-2">{command}</CommandBlock>
                    )}
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-[13px] text-gray-500 dark:text-gray-400 leading-relaxed">
                {note}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
