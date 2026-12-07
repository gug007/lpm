import { SectionHeader } from "@/components/section-header";
import { ShortcutLabel } from "@/components/shortcut-label";

const STEPS = [
  {
    title: "Open Claude Code or Codex in lpm",
    body: <>Start the agent in a project&apos;s tab. It&apos;s the claude or codex you installed, signed in as it already is.</>,
  },
  {
    title: "Press Chat",
    body: (
      <>
        Chat sits at the right of the tab bar, or press <ShortcutLabel mac="⌘⇧Y" />. The same session reads as a
        conversation, even mid-turn.
      </>
    ),
  },
  {
    title: "Press Copy",
    body: <>Under the reply for all of it, on a code block for just the code, or select the words you want.</>,
  },
];

export default function CopySteps() {
  return (
    <section className="border-y border-gray-100 bg-gray-50/70 py-16 sm:py-20 dark:border-gray-800/70 dark:bg-white/[0.015]">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          className="mb-10"
          eyebrow="How to"
          title="Copy from Claude Code or Codex in three steps"
        />
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ title, body }, i) => (
            <li
              key={title}
              className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-[#151515]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-900 text-xs font-bold text-white dark:bg-white dark:text-gray-900">
                {i + 1}
              </span>
              <h3 className="mt-4 text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
