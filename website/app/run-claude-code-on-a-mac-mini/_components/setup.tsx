import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";
import { SETUP_STEPS } from "./setup-steps";

const NOTES = [
  {
    label: "Close the window, or quit",
    body: "Closing lpm's window on the Mac mini only hides it, and Claude Code and Codex keep working. Quitting asks first when an agent is mid-task, and by default it keeps working with lpm closed. The project's services keep running either way.",
  },
  {
    label: "Update between runs",
    body: "Updating lpm on the Mac mini, from its own Update button or from your laptop, restarts lpm there, and Claude Code and Codex keep working through the restart.",
  },
  {
    label: "If it sleeps anyway",
    body: "Claude Code and Codex pause with everything else on the Mac mini until it wakes, and your laptop shows the Mac mini as Not responding.",
  },
];

export default function Setup() {
  return (
    <section
      id="setup"
      className="scroll-mt-20 py-20 sm:py-24 bg-gray-50/60 dark:bg-white/[0.02]"
    >
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Step by step"
          title="How to set up a Mac mini for Claude Code and Codex"
          description="Five steps, each done once. The first four are the agents' own installers and plain macOS settings; lpm comes in when you want to reach the Mac mini from your laptop or phone."
        />
        <ol className="space-y-10">
          {SETUP_STEPS.map(({ title, body, filename, code }, i) => (
            <li key={title}>
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                <span className="mr-2 tabular-nums text-gray-400 dark:text-gray-500">
                  {i + 1}.
                </span>
                {title}
              </h3>
              <p className="mt-2 mb-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {body}
              </p>
              {code && <CodeBlock filename={filename}>{code}</CodeBlock>}
            </li>
          ))}
        </ol>
        <h3 className="mt-14 text-sm font-semibold text-gray-900 dark:text-gray-100">
          With lpm on the Mac mini
        </h3>
        <dl className="mt-4 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-transparent">
          {NOTES.map(({ label, body }) => (
            <div key={label} className="p-5 sm:flex sm:gap-6 sm:p-6">
              <dt className="text-sm font-semibold text-gray-900 sm:w-44 sm:flex-shrink-0 dark:text-gray-100">
                {label}
              </dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-gray-600 sm:mt-0 dark:text-gray-400">
                {body}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
