import { Fragment } from "react";
import { CommandList, type ListedCommand } from "@/components/config/command-list";
import { SectionHeader } from "@/components/section-header";

const GROUPS: { title: string; commands: ListedCommand[] }[] = [
  {
    title: "Inspect what's running",
    commands: [
      {
        about: "Every project, its running state, and active agents",
        command: "lpm list --json",
      },
      {
        about: "One project's services, actions, and live status",
        command: "lpm project myapp",
      },
      { about: "Live agent status across projects", command: "lpm status" },
    ],
  },
  {
    title: "Control services",
    commands: [
      { about: "Start the whole project", command: "lpm start myapp" },
      { about: "Or just one profile", command: "lpm start myapp --profile backend" },
      { about: "Stop it", command: "lpm stop myapp" },
      { about: "Restart a single dev server", command: "lpm service api restart" },
    ],
  },
  {
    title: "Read logs and wait for readiness",
    commands: [
      {
        about: "Last 200 lines of a running service",
        command: "lpm logs frontend -n 200",
      },
      {
        about: "Block until a port answers — no blind sleep loops",
        command: "lpm wait --port 3000 --timeout 60",
      },
    ],
  },
  {
    title: "Run actions and report status",
    commands: [
      {
        about: "Open Claude Code in a new lpm terminal with a prompt",
        command: 'lpm run claude --prompt "fix the failing spec"',
      },
      {
        about: "Close the tab it opened once that agent is done",
        command: "lpm close myapp-1795290097781 --when-done",
      },
      {
        about: "Flag the project as waiting on you in the sidebar",
        command: "lpm set-status review Waiting",
      },
    ],
  },
];

export default function Commands() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="The CLI, up close"
          title="Real commands your agents run"
          description="These are the commands the skill teaches. Project name is inferred from the terminal, so agents rarely have to name it."
        />

        <div className="space-y-8">
          {GROUPS.map(({ title, commands }) => (
            <CommandList key={title} title={title} commands={commands} />
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
          {(
            [
              ["0", "success"],
              ["2", "not found / app not running"],
              ["1", "error / timeout"],
            ] as const
          ).map(([code, label], i) => (
            <Fragment key={code}>
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className="mx-2 text-gray-300 dark:text-gray-600"
                >
                  ·
                </span>
              )}
              <span className="font-mono text-gray-600 dark:text-gray-300">
                exit {code}
              </span>{" "}
              {label}
            </Fragment>
          ))}
        </p>
      </div>
    </section>
  );
}
