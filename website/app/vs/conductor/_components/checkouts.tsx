import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { PORT_IN_USE_PATH } from "@/lib/links";

type Checkout = {
  name: string;
  body: string;
};

const CHECKOUTS: Checkout[] = [
  {
    name: "Worktree",
    body: "Made with git worktree from the current commit, on a branch named for the copy. Your .env, *.local overrides and key files come across by default, and any of them can be a symlink instead so a secret lives in one place. Tick Install dependencies and lpm runs the repo's npm, yarn, pnpm or bun install inside it.",
  },
  {
    name: "Full copy",
    body: "The folder with the edits you haven't committed, unless you strip them, and a Git repository of its own. Build output and caches stay behind, and by default lpm then pulls the newest commits. Two full copies can sit on the same branch name, which two worktrees of one repo never can.",
  },
];

export default function Checkouts() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Workspaces and copies"
          title="Same isolation, with the services attached"
          description="Both tools keep agents out of each other's folder. lpm also knows what that folder has to run."
          className="mb-12"
        />

        <p className="text-sm sm:text-base leading-relaxed text-gray-600 dark:text-gray-400">
          A Conductor workspace is a branch and working tree, a setup script
          that runs once it exists, and a Run button for the commands you gave
          it. An lpm copy arrives with the parent project&apos;s services,
          profiles and actions already declared, so bringing its stack up is
          the Start button rather than a script you maintain. You choose which
          kind of checkout each batch gets:
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {CHECKOUTS.map((checkout) => (
            <article
              key={checkout.name}
              className="rounded-2xl border border-gray-200 dark:border-gray-800 p-6"
            >
              <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                {checkout.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {checkout.body}
              </p>
            </article>
          ))}
        </div>

        <p className="mt-6 rounded-2xl border border-gray-200 bg-gray-50/60 p-6 text-sm leading-relaxed text-gray-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400">
          Ports are where Conductor does more by default. It sets aside ten
          for every workspace and gives your scripts the first as{" "}
          <code className="font-mono text-xs">CONDUCTOR_PORT</code>, so three
          copies of one app can listen at once if your Run action uses it. lpm
          reads the port
          each service declares and, as a copy starts, asks, frees it or stops
          with an error, your pick per service. To run copies side by side,
          turn on Give each copy its own ports: copy 1 runs a service on 3100
          where the original uses 3000, and each service gets its port as{" "}
          <code className="font-mono text-xs">PORT</code>, which its command
          has to read. More on{" "}
          <Link
            href={PORT_IN_USE_PATH}
            className="font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
          >
            what holds a port and how to free it
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
