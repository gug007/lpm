import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { AGENT_COUNT, SERVICE_COUNT } from "./before-after-data";
import { CompareDescription } from "./before-after-descriptions";
import { WindowCount } from "./before-after-legend";
import { LpmPanel, PANEL_ASPECT, PilePanel } from "./before-after-stage";
import { StateLegend } from "./before-after-state-legend";

// Each picture wears its own count, so the numbers say it before the pictures
// do. Captions and panels share grid rows, so both panels start on one line,
// and the columns split by aspect so both panels come out the same height.
const FIGURE = "min-w-0 md:row-span-2 md:grid md:grid-rows-subgrid";
const COLUMNS = {
  "--pile": `${PANEL_ASPECT.pile}fr`,
  "--lpm": `${PANEL_ASPECT.lpm}fr`,
} as CSSProperties;

export function BeforeAfter() {
  return (
    <section id="before-after" className="relative overflow-x-clip py-12 sm:py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          className="mb-10 sm:mb-12"
          eyebrow="Before / after"
          title="Stop hunting for the window that’s waiting on you"
          description={`Same ${SERVICE_COUNT} services and ${AGENT_COUNT} agents, and a sidebar that shows which one needs you.`}
        />
        <CompareDescription />
        <div
          data-state-scope
          style={COLUMNS}
          className="grid gap-y-8 md:grid-cols-[minmax(0,var(--pile))_auto_minmax(0,var(--lpm))] md:gap-x-5 md:gap-y-4"
        >
          <figure className={`${FIGURE} md:col-start-1`}>
            <figcaption className="mb-4 md:mb-0">
              <WindowCount side="before" />
            </figcaption>
            <PilePanel />
          </figure>
          <div
            aria-hidden="true"
            className="hidden flex-col items-center gap-1 self-center text-gray-400 md:col-start-2 md:row-start-2 md:flex dark:text-gray-500"
          >
            <ArrowRight className="h-6 w-6" strokeWidth={1.75} />
            <span className="font-mono text-[11px]">lpm</span>
          </div>
          <figure className={`${FIGURE} md:col-start-3 md:row-start-1`}>
            <figcaption className="mb-4 md:mb-0">
              <WindowCount side="after" />
            </figcaption>
            <LpmPanel />
          </figure>
          <div className="md:col-start-3">
            <StateLegend />
          </div>
        </div>
      </div>
    </section>
  );
}
