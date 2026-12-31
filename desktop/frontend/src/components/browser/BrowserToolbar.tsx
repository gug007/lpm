import { useRef, type ReactNode } from "react";
import { useBrowserWidths } from "../../store/browserWidths";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import { BrowserTools, type BrowserToolsProps } from "./BrowserTools";
import { BrowserToolsMenu } from "./BrowserToolsMenu";
import { LoadingLine } from "./LoadingLine";
import { PageErrorsButton } from "./PageErrorsButton";
import { PageWidthLabel } from "./PageWidthLabel";
import { PageZoomButton } from "./PageZoomButton";
import { PickButton } from "./PickButton";
import { ReloadButton } from "./ReloadButton";
import { TOOLBAR_BTN } from "./toolbarButton";
import type { PageLoading } from "./usePageLoading";
import { useToolbarFold } from "./useToolbarFold";

interface BrowserToolbarProps extends BrowserToolsProps {
  loading: PageLoading | null;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  /** The address field. */
  children: ReactNode;
}

export function BrowserToolbar({
  loading,
  onBack,
  onForward,
  onReload,
  onStop,
  children,
  ...tools
}: BrowserToolbarProps) {
  const { id, projectName, pick, fit, zoom } = tools;
  const fieldRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const width = useBrowserWidths((s) => s.widths[id]);
  const folded = useToolbarFold(fieldRef, toolsRef, `${width !== undefined} ${fit !== null} ${zoom.level !== 1} ${pick.picking} ${pick.count} ${pick.target?.to}`);

  return (
    <div className="relative flex items-center gap-1 border-b border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1.5">
      <button type="button" className={TOOLBAR_BTN} onClick={onBack} title="Back" aria-label="Back">
        <ChevronLeftIcon />
      </button>
      <button type="button" className={TOOLBAR_BTN} onClick={onForward} title="Forward" aria-label="Forward">
        <ChevronRightIcon />
      </button>
      <ReloadButton loading={loading !== null} onReload={onReload} onStop={onStop} />
      <div ref={fieldRef} className="min-w-0 flex-1">
        {children}
      </div>
      <PageErrorsButton id={id} projectName={projectName} />
      <div ref={toolsRef} className="flex shrink-0 items-center gap-1">
        {folded ? (
          <>
            <PageZoomButton zoom={zoom} disabled={tools.disabled} />
            {fit !== null && width !== undefined && <PageWidthLabel width={width} fit={fit} />}
            {pick.picking && <PickButton pick={pick} disabled={tools.disabled} className={TOOLBAR_BTN} />}
            <BrowserToolsMenu {...tools} />
          </>
        ) : (
          <BrowserTools {...tools} />
        )}
      </div>
      <LoadingLine loading={loading} />
    </div>
  );
}
