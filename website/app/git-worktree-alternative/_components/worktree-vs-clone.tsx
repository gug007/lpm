import { ArrowDown } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import ComparisonTable from "./comparison-table";
import { VS_CLONE_COLUMNS, VS_CLONE_ROWS } from "./worktree-vs-clone-data";
import { INLINE_CODE } from "./page-styles";

export default function WorktreeVsClone() {
  return (
    <section id="worktree-vs-clone" className="pt-20 pb-4 sm:pt-24">
      <div className="mx-auto max-w-4xl px-6">
        <SectionHeader
          eyebrow="Worktree or second clone?"
          title="Git worktree vs clone"
          className="mb-4"
        />
        <p className="mx-auto max-w-2xl text-pretty text-center text-[15px] leading-relaxed text-gray-600 dark:text-gray-400 sm:text-base">
          A Git worktree is a second checkout of the same repository: it shares
          history, branches and config, takes little extra disk, and by default
          can&apos;t check out a branch that another worktree already has. A
          clone is a separate repository: it can sit on any branch and stands
          on its own, but keeps its own history and trades commits through push
          and fetch. Neither brings <code className={INLINE_CODE}>.env</code>{" "}
          files, <code className={INLINE_CODE}>node_modules</code> or
          uncommitted edits.
        </p>

        <div className="mt-8 sm:mt-10">
          <ComparisonTable
            columns={VS_CLONE_COLUMNS}
            rows={VS_CLONE_ROWS}
            caption="Git worktree and git clone compared on nine properties"
            labelWidth="md:w-[24%]"
            columnWidths={["md:w-[38%]", "md:w-[38%]"]}
          />
        </div>

        <p className="mx-auto mt-6 max-w-2xl text-pretty text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          Pick a worktree for a quick second branch that shares one history.
          Pick a clone when you need the same branch twice, or a repository you
          can move or delete on its own. If the new folder also needs your .env,
          node_modules and uncommitted edits, copy the whole project instead.{" "}
          <a
            href="#comparison"
            className="inline-flex items-center gap-1 font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 transition-colors hover:decoration-gray-900 dark:text-gray-100 dark:decoration-gray-700 dark:hover:decoration-gray-100"
          >
            See how a full copy compares
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          </a>
        </p>
      </div>
    </section>
  );
}
