import { ChevronDown } from "lucide-react";
import { MAX_LINES } from "../layoutLines";
import type { LayoutStageProps } from "../rowLayoutDnd";
import { detailShows, detailText } from "../sidebarRowDetails";
import type { RowDetail, RowSide, SidebarRowLayout } from "../sidebarRowLayout";
import { ProjectStatusLight } from "./ProjectStatusLight";
import type { RowSample } from "./rowSample";
import { RowLayoutStageFrame } from "./RowLayoutStageFrame";
import { RowLayoutStageSide } from "./RowLayoutStageSide";
import { SidebarRowDetail } from "./SidebarRowDetail";

interface RowLayoutStageProps extends LayoutStageProps<RowDetail> {
  lineCount: number;
  sample: RowSample;
  layout: SidebarRowLayout;
  // A sidebar row's own width, before it's drawn bigger here.
  rowWidth: number;
  onRemoveLine: (line: number) => void;
  onAddLine: () => void;
}

const SIDES: RowSide[] = ["left", "right"];

/** The Row builder's layout: the sample project's row, drawn as the sidebar
 *  draws it, bigger, with every side of every line a place to drop. */
export function RowLayoutStage({
  lineCount,
  sample,
  layout,
  rowWidth,
  onRemoveLine,
  onAddLine,
  ...stage
}: RowLayoutStageProps) {
  const multi = lineCount > 1;

  const contentOf = (detail: RowDetail, right: boolean) =>
    detailShows(detail, sample.data, sample.builtIns.flags, layout) ? (
      <SidebarRowDetail
        detail={detail}
        data={sample.data}
        layout={layout}
        builtIns={sample.builtIns.nodes}
        chip={right}
      />
    ) : null;
  const valueOf = (detail: RowDetail) => detailText(detail, sample.data, sample.builtIns.flags, layout);

  const sideOf = (line: number, side: RowSide) => (
    <RowLayoutStageSide
      key={side}
      stage={stage}
      line={line}
      side={side}
      nameLine={line === 0}
      contentOf={contentOf}
      valueOf={valueOf}
    />
  );

  return (
    <RowLayoutStageFrame
      lineCount={lineCount}
      maxLines={MAX_LINES}
      noun="row"
      width={rowWidth}
      canRemove={(line) => line > 0}
      onRemoveLine={onRemoveLine}
      onAddLine={onAddLine}
    >
      <div
        className={`flex w-full gap-3 rounded-md bg-[var(--bg-active)] px-3 text-sm text-[var(--text-primary)] ${
          multi ? "items-start py-1" : "items-center py-2"
        }`}
      >
        <span className="flex h-5 shrink-0 items-center">
          {sample.project ? (
            <ProjectStatusLight project={sample.project} />
          ) : (
            <span className="h-2 w-2 rounded-full border-[1.5px] border-[var(--text-muted)]" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          {Array.from({ length: lineCount }, (_, i) =>
            i === 0 ? (
              <span key={i} data-row-line className="group/line flex h-5 min-w-0 items-center gap-3">
                <span className="min-w-0 truncate" title="The dot and the name always start the row">
                  {sample.name}
                </span>
                <span className="flex min-w-0 flex-1 items-center self-stretch text-[11px] text-[var(--text-muted)]">
                  {SIDES.map((side) => sideOf(0, side))}
                </span>
                {sample.builtIns.agents && (
                  <span
                    className="flex w-5 shrink-0 justify-end text-[var(--text-muted)] opacity-60"
                    title="The agent arrow always ends line 1"
                  >
                    <ChevronDown size={12} aria-hidden="true" />
                  </span>
                )}
              </span>
            ) : (
              <span
                key={i}
                data-row-line
                className="group/line mt-px flex min-w-0 items-center text-[10px] leading-[13px] text-[var(--text-muted)]"
              >
                {SIDES.map((side) => sideOf(i, side))}
              </span>
            ),
          )}
        </span>
      </div>
    </RowLayoutStageFrame>
  );
}
