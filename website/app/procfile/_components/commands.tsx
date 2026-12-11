import { CODE } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { CommandTable } from "./command-table";
import { TOOL_COMMANDS } from "./commands-data";

export default function Commands() {
  return (
    <section
      id="commands"
      className="scroll-mt-20 border-y border-gray-200 bg-gray-50/60 py-16 sm:py-20 dark:border-gray-800/60 dark:bg-white/[0.015]"
    >
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader
          title="Your commands, in lpm"
          description="Every one of these is a button or a tab in the app as well. The commands are here for scripts, and for your agents."
          className="mb-6"
        />
        <nav
          aria-label="Choose a tool"
          className="mb-12 flex flex-wrap justify-center gap-2"
        >
          {TOOL_COMMANDS.map(({ id, name }) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-9 items-center rounded-full border border-gray-200 bg-white px-4 text-[13px] font-medium text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900 dark:border-gray-700 dark:bg-transparent dark:text-gray-300 dark:hover:border-gray-500 dark:hover:text-white"
            >
              {name}
            </a>
          ))}
        </nav>
        <div className="space-y-14">
          {TOOL_COMMANDS.map((tool) => (
            <CommandTable key={tool.id} {...tool} />
          ))}
        </div>
        <p className="mt-12 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Starting, stopping and restarting go through the app, so keep lpm
          open for those. <code className={CODE}>lpm list</code>{" "}and{" "}
          <code className={CODE}>lpm logs</code>{" "}work with it closed too.
        </p>
      </div>
    </section>
  );
}
