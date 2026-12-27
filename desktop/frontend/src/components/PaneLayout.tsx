import { useRef, useCallback } from "react";
import { PaneView, type PaneViewProps } from "./PaneView";
import type { PaneNode, PaneSplit } from "../paneTree";
import { servicesPaneId } from "../paneTree";
import { runCells } from "../paneRuns";

const DIVIDER_PX = 7;

export interface PaneLayoutProps extends Omit<PaneViewProps, "pane" | "focused" | "fullscreen" | "searchActive"> {
  node: PaneNode;
  focusedPaneId: string | null;
  fullscreenPaneId: string | null;
  searchPaneId: string | null;
  onRatioChange: (path: number[], ratio: number) => void;
  onEvenOut: (path: number[]) => void;
  path?: number[];
  // services are only rendered on one leaf in the whole tree.
  // Nested calls compute this once at the root and propagate the id down
  // so inner PaneLayouts don't need to walk the tree again.
  primaryPaneId?: string;
}

export function PaneLayout(props: PaneLayoutProps) {
  const { node, path = [], focusedPaneId, fullscreenPaneId, searchPaneId, services, primaryPaneId } = props;
  const rootPrimaryId = primaryPaneId ?? servicesPaneId(node);

  if (node.kind === "leaf") {
    return (
      <PaneView
        {...props}
        pane={node}
        focused={focusedPaneId === node.id}
        fullscreen={fullscreenPaneId === node.id}
        searchActive={searchPaneId === node.id}
        services={node.id === rootPrimaryId ? services : undefined}
      />
    );
  }

  return <SplitView {...props} split={node} path={path} primaryPaneId={rootPrimaryId} />;
}

interface SplitViewProps extends PaneLayoutProps {
  split: PaneSplit;
}

function SplitView({ split, path = [], onRatioChange, onEvenOut, primaryPaneId, ...rest }: SplitViewProps) {
  const { direction, ratio, a, b } = split;
  const containerRef = useRef<HTMLDivElement>(null);
  const isRow = direction === "row";
  // The ratio shares out what the dividers of the whole row or column leave, so
  // panes given the same share come out the same size however they nest.
  const cellsA = runCells(a, direction);
  const cellsB = runCells(b, direction);
  const dividers = DIVIDER_PX * (cellsA + cellsB - 1);
  const dividersA = DIVIDER_PX * (cellsA - 1);

  const onDividerDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const total = (isRow ? rect.width : rect.height) - dividers;
      if (total <= 0) return;
      const origin = (isRow ? rect.left : rect.top) + dividersA;

      // rAF-throttle: coalesce multiple mousemoves per frame into one
      // tree update so a fast drag doesn't re-render the whole pane tree
      // at 1kHz.
      let rafId = 0;
      let pendingPos = 0;
      const onMove = (ev: MouseEvent) => {
        pendingPos = isRow ? ev.clientX : ev.clientY;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          onRatioChange(path, (pendingPos - origin) / total);
        });
      };
      const onUp = () => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      };
      document.body.style.userSelect = "none";
      document.body.style.cursor = isRow ? "col-resize" : "row-resize";
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [isRow, path, onRatioChange, dividers, dividersA],
  );

  const dim = isRow ? "width" : "height";
  const share = (of: number, inner: number) => `calc((100% - ${dividers}px) * ${of} + ${inner}px)`;
  const aStyle = { [dim]: share(ratio, dividersA) } as React.CSSProperties;
  const bStyle = { [dim]: share(1 - ratio, dividers - DIVIDER_PX - dividersA) } as React.CSSProperties;

  // 7px hit zone, 3px visible bar: padding is excluded from the painted
  // background via bg-clip-content.
  const dividerClass = `shrink-0 bg-[var(--bg-sidebar)] bg-clip-content hover:bg-[var(--accent-cyan)] transition-colors ${
    isRow ? "w-[7px] px-[2px] cursor-col-resize" : "h-[7px] py-[2px] cursor-row-resize"
  }`;

  return (
    <div
      ref={containerRef}
      className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${isRow ? "flex-row" : "flex-col"}`}
    >
      <div className="flex min-h-0 min-w-0 overflow-hidden" style={aStyle}>
        <PaneLayout {...rest} node={a} path={[...path, 0]} onRatioChange={onRatioChange} onEvenOut={onEvenOut} primaryPaneId={primaryPaneId} />
      </div>
      <div onMouseDown={onDividerDown} onDoubleClick={() => onEvenOut(path)} className={dividerClass} />
      <div className="flex min-h-0 min-w-0 overflow-hidden" style={bStyle}>
        <PaneLayout {...rest} node={b} path={[...path, 1]} onRatioChange={onRatioChange} onEvenOut={onEvenOut} primaryPaneId={primaryPaneId} />
      </div>
    </div>
  );
}
