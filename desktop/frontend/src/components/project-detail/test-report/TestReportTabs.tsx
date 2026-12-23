import type { ReactNode } from "react";
import { reportTabs, type ReportTab, type TestReport } from "../../../testReport";

interface TestReportTabsProps {
  report: TestReport;
  tab: ReportTab;
  onPick: (tab: ReportTab) => void;
  children?: ReactNode;
}

const PICKED: Record<ReportTab, string> = {
  failed: "text-[var(--accent-red)]",
  passed: "text-[var(--accent-green)]",
  output: "text-[var(--text-primary)]",
};

export function TestReportTabs({ report, tab, onPick, children }: TestReportTabsProps) {
  return (
    <div className="flex items-center gap-2 px-3 pb-2">
      <div role="tablist" aria-label="Test results" className="flex min-w-0 flex-wrap items-center gap-0.5">
        {reportTabs(report).map((t) => (
          <button
            key={t.tab}
            type="button"
            role="tab"
            aria-selected={t.tab === tab}
            onClick={() => onPick(t.tab)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
              t.tab === tab
                ? `bg-[var(--bg-active)] ${PICKED[t.tab]}`
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
