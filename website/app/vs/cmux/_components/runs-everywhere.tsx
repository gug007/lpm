import Link from "next/link";
import {
  APPS,
  type AppRow,
} from "@/app/best-apps-to-run-multiple-coding-agents/_components/apps-data";
import { MUTED_LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { GlanceTable } from "@/components/vs/glance-table";
import {
  BEST_AGENT_APPS_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
} from "@/lib/links";

const NAMES = ["cmux", "lpm", "Orca", "T3 Code", "Herdr", "Pane"];

const ROWS = NAMES.flatMap((name) => APPS.filter((app) => app.name === name));

const COLUMNS: { key: Exclude<keyof AppRow, "name" | "href">; label: string }[] = [
  { key: "runsOn", label: "Runs on" },
  { key: "keptApart", label: "Keeps agents apart" },
  { key: "needsYou", label: "Shows who needs you" },
  { key: "price", label: "Price" },
];

export default function RunsEverywhere() {
  return (
    <section id="windows-and-linux" className="scroll-mt-20 pb-16 sm:pb-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="On Windows and Linux"
          title="What you can use instead"
          description="Five free apps that do run on Windows and Linux, with cmux for reference. lpm is ours."
          className="mb-10"
        />
        <GlanceTable columns={COLUMNS} rows={ROWS} referenceName="cmux" />
        <p className="mt-6 text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          More detail in{" "}
          <Link href={BEST_AGENT_APPS_PATH} className={MUTED_LINK}>
            the best apps to run multiple coding agents
          </Link>{" "}
          and{" "}
          <Link href={WINDOWS_TERMINAL_DEVELOPERS_PATH} className={MUTED_LINK}>
            the best terminal for Claude Code on Windows
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
