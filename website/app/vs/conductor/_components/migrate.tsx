import type { ReactNode } from "react";
import { CodeBlock } from "@/components/config/code-block";
import { SectionHeader } from "@/components/section-header";

const CODE =
  "rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[0.85em] text-gray-800 dark:bg-white/[0.06] dark:text-gray-200";

type Equivalent = {
  from: string;
  to: ReactNode;
  note?: string;
};

const EQUIVALENTS: Equivalent[] = [
  {
    from: "a new workspace",
    to: (
      <>
        <code className={CODE}>lpm worktree</code> or{" "}
        <code className={CODE}>lpm duplicate</code>, from 1 to 50 at once
      </>
    ),
  },
  {
    from: "a workspace from an issue",
    to: <code className={CODE}>lpm worktree --issue 482</code>,
    note: "The branch takes the issue's name, its pull request closes the issue, and the issue becomes the prompt unless you write one yourself. GitHub and GitLab both work.",
  },
  {
    from: "the setup script",
    to: (
      <>
        Setup script, under Advanced in the New worktree dialog, or{" "}
        <code className={CODE}>copySetup</code> in the config
      </>
    ),
  },
  {
    from: "actions behind the Run button",
    to: "services you start, stop and restart one by one, plus actions as buttons",
  },
  {
    from: "Files to copy and .worktreeinclude",
    to: <code className={CODE}>worktreeFiles</code>,
    note: "Leave it out and worktrees pick up the ignored files that look like local configuration; an empty worktreeFiles brings nothing.",
  },
  {
    from: "Nonconcurrent run mode",
    to: <code className={CODE}>portConflict: free</code>,
    note: "Starting one copy stops whatever holds that service's port, so the newest copy is the one listening.",
  },
  {
    from: "routines",
    to: "automations, which run on your own machine",
  },
  {
    from: "remote control from the iOS app",
    to: "lpm Link, on iPhone, iPad or Android",
  },
  {
    from: "Conductor MCP",
    to: (
      <>
        the <code className={CODE}>lpm</code> CLI, which agents call
        themselves
      </>
    ),
  },
];

export default function Migrate() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Moving over"
          title="Where each Conductor habit lands in lpm"
          className="mb-12"
        />

        <p className="text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
          Conductor keeps a repository&apos;s scripts in its settings on your
          Mac. In lpm, the same knowledge sits in the project&apos;s config:
          what each service runs and listens on, what a port clash should do,
          and which ignored files a new worktree takes along.
        </p>

        <div className="mt-6">
          <CodeBlock filename="~/.lpm/projects/shop.yml">
            {`services:
  web:
    cmd: npm run dev
    port: 3000
    portConflict: free
  worker:
    cmd: npm run worker

worktreeFiles:
  copy: [.env.local]
  link: [config/master.key]`}
          </CodeBlock>
        </div>

        <ul className="mt-2 space-y-3">
          {EQUIVALENTS.map((row) => (
            <li
              key={row.from}
              className="rounded-2xl border border-gray-200 px-5 py-4 dark:border-gray-800"
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                <span className="text-gray-500 dark:text-gray-400">
                  {row.from}
                </span>
                <span
                  aria-hidden="true"
                  className="text-gray-500 dark:text-gray-400"
                >
                  &rarr;
                </span>
                <span className="min-w-0 text-gray-900 dark:text-gray-100">
                  {row.to}
                </span>
              </div>
              {row.note && (
                <p className="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                  {row.note}
                </p>
              )}
            </li>
          ))}
        </ul>

        <p className="mt-6 text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
          Two things have no lpm counterpart: line comments sent from the diff,
          and a cloud machine to run a workspace on. If you lean on either,
          keep Conductor for that work.
        </p>
      </div>
    </section>
  );
}
