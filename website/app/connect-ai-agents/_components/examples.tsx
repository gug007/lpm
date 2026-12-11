import { SectionHeader } from "@/components/section-header";

const EXAMPLES: { prompt: string; command: string; result: string }[] = [
  {
    prompt:
      "Show the last 10 commits that touched the billing code, in a new terminal.",
    command: 'lpm run --command "git log -n 10 --oneline -- src/billing"',
    result: "A new tab opens in lpm with the list in it.",
  },
  {
    prompt:
      "Open three more Claude tabs here, and have each one look at a different failing test.",
    command: 'lpm run claude --prompt "Fix the failing test in cart.spec.ts"',
    result:
      "It runs the command once for each test, and three tabs start working in the same project.",
  },
  {
    prompt: "Try three different fixes for this, each in its own copy.",
    command: 'lpm duplicate -n 3 --run claude --prompt "Fix the flaky login test"',
    result:
      "Three copies line up under the project in the sidebar, each with its own Claude at work.",
  },
];

const LABEL =
  "text-[11px] font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400";

export default function Examples() {
  return (
    <section className="pb-20 sm:pb-24">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          title="Ask in plain words"
          description="You never type these commands. The agent picks one from what you asked for."
          className="mb-10"
        />
        <ul className="grid gap-4 lg:grid-cols-3">
          {EXAMPLES.map(({ prompt, command, result }) => (
            <li
              key={command}
              className="flex min-w-0 flex-col rounded-2xl border border-gray-200 p-6 dark:border-gray-800"
            >
              <p className={LABEL}>You ask</p>
              <p className="mt-2 text-[15px] leading-relaxed text-gray-900 dark:text-gray-100">
                {prompt}
              </p>
              <p className={`${LABEL} mt-6`}>It runs</p>
              <code className="mt-2 block whitespace-pre-wrap rounded-lg bg-gray-100 px-3 py-2.5 font-mono text-xs leading-relaxed text-gray-800 [overflow-wrap:anywhere] dark:bg-white/[0.06] dark:text-gray-200">
                {command}
              </code>
              <p className={`${LABEL} mt-6`}>You get</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {result}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
