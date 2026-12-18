import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { docsPath } from "@/lib/docs-pages";
import { vsPath } from "@/lib/links";

const PARTS = [
  {
    conductor: "Workspaces",
    lpm: "Drag the workspace folders onto lpm's sidebar and each one opens where it is, on its branch.",
  },
  {
    conductor: "Run button actions",
    lpm: "Services, which Start runs together, each with its own live output.",
  },
  {
    conductor: "Setup script",
    lpm: "Install dependencies in the New worktree dialog, and an action for anything else.",
  },
  {
    conductor: "Files to copy",
    lpm: "Bring ignored files, in the same dialog. .env files come along by default.",
  },
  {
    conductor: "CONDUCTOR_PORT",
    lpm: "PORT for each service, once Give each worktree its own ports is on.",
  },
];

const LINK_CLASS =
  "font-medium text-gray-900 underline underline-offset-2 dark:text-white";

export default function FromConductor() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="Moving over"
          title="Bring your Conductor setup with you"
          description="Most of a Conductor workspace has a direct counterpart in lpm, and you can keep Conductor installed while you try it."
          className="mb-10"
        />

        <dl className="divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {PARTS.map((part) => (
            <div
              key={part.conductor}
              className="grid gap-1 px-5 py-4 sm:grid-cols-[11rem_1fr] sm:gap-6"
            >
              <dt className="text-sm font-semibold text-gray-900 dark:text-white">
                {part.conductor}
              </dt>
              <dd className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {part.lpm}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-6 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
          The{" "}
          <Link href={docsPath("move-from-conductor")} className={LINK_CLASS}>
            Move from Conductor
          </Link>{" "}
          guide walks through each step, and{" "}
          <Link href={vsPath("conductor")} className={LINK_CLASS}>
            lpm vs Conductor
          </Link>{" "}
          compares the two row by row, including the three places Conductor is
          ahead. If you pick Pane instead, it reads conductor.json for your
          scripts, and Paseo reads the same .worktreeinclude file Conductor
          does.
        </p>
      </div>
    </section>
  );
}
