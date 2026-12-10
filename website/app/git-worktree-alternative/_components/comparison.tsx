import { SectionHeader } from "@/components/section-header";
import ComparisonTable from "./comparison-table";
import { COMPARISON_COLUMNS, COMPARISON_ROWS } from "./comparison-data";

export default function Comparison() {
  return (
    <section id="comparison" className="pt-20 pb-6 sm:pt-24">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="Side by side"
          title="Git worktree vs git clone vs lpm Duplicate"
          description="What gets copied, and what stays shared, row by row."
          className="mb-10 sm:mb-12"
        />

        <ComparisonTable
          columns={COMPARISON_COLUMNS}
          rows={COMPARISON_ROWS}
          caption="Git worktree, git clone and lpm Duplicate compared on ten properties"
          labelWidth="md:w-[19%]"
          columnWidths={["md:w-[25%]", "md:w-[25%]", "md:w-[31%]"]}
          highlightIndex={COMPARISON_COLUMNS.length - 1}
        />

        <p className="mx-auto mt-4 max-w-2xl text-center text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          The lpm column assumes the project folder is the repository root. If
          the project is a subfolder of a larger repository, the copy is a
          plain folder next to it, inside that same repository, with no .git
          of its own.
        </p>
      </div>
    </section>
  );
}
