import { ExternalLink } from "lucide-react";
import { CodeIcon, MoonIcon, SunIcon } from "../icons";
import { HAS_PAGE_THEME, INSPECT_LABEL, inspectPage, openOutside, OUTSIDE_LABEL, pageThemeLabel } from "./browserToolActs";
import { PageSizeButtons } from "./PageSizeButtons";
import { PageZoomButton } from "./PageZoomButton";
import { PickButton } from "./PickButton";
import { TOOLBAR_BTN } from "./toolbarButton";
import type { PageZoom } from "./usePageZoom";
import type { PagePick } from "./usePickInBrowser";

export interface BrowserToolsProps {
  id: string;
  projectName: string;
  /** No page is on show to use them on. */
  disabled: boolean;
  /** How much smaller the page is drawn for the width picked for it to fit. */
  fit: number | null;
  zoom: PageZoom;
  pick: PagePick;
  dark: boolean;
  onToggleDark: () => void;
}

/** What the browser toolbar does to the page, side by side. */
export function BrowserTools({ id, projectName, disabled, fit, zoom, pick, dark, onToggleDark }: BrowserToolsProps) {
  return (
    <>
      <PageZoomButton zoom={zoom} disabled={disabled} />
      <PageSizeButtons id={id} disabled={disabled} fit={fit} />
      <PickButton pick={pick} disabled={disabled} className={TOOLBAR_BTN} />
      <button
        type="button"
        className={TOOLBAR_BTN}
        onClick={() => inspectPage(id)}
        disabled={disabled}
        title={INSPECT_LABEL}
        aria-label={INSPECT_LABEL}
      >
        <CodeIcon />
      </button>
      <button
        type="button"
        className={TOOLBAR_BTN}
        onClick={() => openOutside(id, projectName)}
        disabled={disabled}
        title={OUTSIDE_LABEL}
        aria-label={OUTSIDE_LABEL}
      >
        <ExternalLink />
      </button>
      {HAS_PAGE_THEME && (
        <button
          type="button"
          className={TOOLBAR_BTN}
          onClick={onToggleDark}
          title={pageThemeLabel(dark)}
          aria-label={pageThemeLabel(dark)}
        >
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>
      )}
    </>
  );
}
