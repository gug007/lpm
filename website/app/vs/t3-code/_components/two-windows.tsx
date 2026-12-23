import { SectionHeader } from "@/components/section-header";

const SIDES = [
  {
    name: "In T3 Code",
    points: [
      "You open a thread and type into it. T3 Code runs the agent behind it and shows the answer in its own design.",
      "Every agent looks the same, whichever one you picked.",
      "A new command in Claude Code or Codex may have to wait for a T3 Code update.",
    ],
  },
  {
    name: "In lpm",
    points: [
      "You open a tab, and Claude Code or Codex runs in it as it would in any terminal.",
      "Press Chat to read the same session as a conversation, and press it again to go back.",
      "Whatever you update in the CLI is there the next time you open it.",
    ],
  },
];

export default function TwoWindows() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="The main difference"
          title="A chat app for agents, or the agents themselves"
          description="Both run the same Claude Code and Codex on your computer. What you look at while they work is not the same."
          className="mb-10"
        />
        <div className="grid gap-4 md:grid-cols-2">
          {SIDES.map(({ name, points }) => (
            <article
              key={name}
              className="rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                {name}
              </h3>
              <ul className="mt-3 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
