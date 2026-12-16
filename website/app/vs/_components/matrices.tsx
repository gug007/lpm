import { SectionHeader } from "@/components/section-header";
import { ComparisonBasis } from "@/components/vs/comparison-basis";
import { VS_REVIEWED, VS_REVIEWED_ISO } from "@/components/vs/reviewed";
import { checkedLabel } from "@/lib/rival-facts";
import { ComparisonTable } from "./comparison-table";
import { HUB_SOURCES } from "./hub-data";
import { MatrixTabs } from "./matrix-tabs";
import { TOOL_COLUMNS, TOOL_ROWS } from "./tool-matrix-data";
import { ToolMatrixFootnote } from "./tool-matrix-footnote";
import {
  WORKSPACE_COLUMNS,
  WORKSPACE_ROWS,
  WORKSPACE_SOURCES,
  WORKSPACES_CHECKED,
} from "./workspace-matrix-data";

const EYEBROW = "Every tool, side by side";

export function Matrices() {
  const workspacesChecked = checkedLabel(WORKSPACES_CHECKED);

  return (
    <MatrixTabs
      tabs={[
        {
          id: "dev-stacks",
          label: "Ways to run a dev stack",
          header: (
            <SectionHeader
              eyebrow={EYEBROW}
              title="The capabilities that actually differ"
              description="Thirteen rows, each one a place where the nine columns genuinely differ."
              className="mb-8"
            />
          ),
          panel: (
            <>
              <ComparisonTable columns={TOOL_COLUMNS} rows={TOOL_ROWS} />
              <ToolMatrixFootnote />
              <div className="mt-10">
                <ComparisonBasis
                  reviewed={VS_REVIEWED}
                  reviewedIso={VS_REVIEWED_ISO}
                  sources={HUB_SOURCES}
                  lpmNote="Where we cannot name a workflow difference we do not invent one."
                />
              </div>
            </>
          ),
        },
        {
          id: "agent-workspaces",
          label: "Agent workspaces",
          header: (
            <SectionHeader
              eyebrow={EYEBROW}
              title="lpm next to the other agent workspaces"
              description={`Checked on each tool's own site on ${workspacesChecked}. Open Conductor or cmux for the full comparison.`}
              className="mb-8"
            />
          ),
          panel: (
            <>
              <ComparisonTable columns={WORKSPACE_COLUMNS} rows={WORKSPACE_ROWS} />
              <p className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
                Prices are for one person, without the agent&apos;s own
                subscription. Emdash Classic is the open-source desktop app,
                which now gets fixes only; its successor, Emdash 2.0, has a
                waitlist. &ldquo;None listed&rdquo; and &ldquo;not
                documented&rdquo; mean the tool&apos;s site doesn&apos;t
                mention it.
              </p>
              <div className="mt-10">
                <ComparisonBasis
                  reviewed={workspacesChecked}
                  reviewedIso={WORKSPACES_CHECKED}
                  sources={WORKSPACE_SOURCES}
                  lpmNote="The sources for Conductor and cmux are on their own pages."
                />
              </div>
            </>
          ),
        },
      ]}
    />
  );
}
