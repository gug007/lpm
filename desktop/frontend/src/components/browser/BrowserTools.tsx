import { CodeIcon, MoonIcon, SunIcon } from "../icons";
import { HAS_PAGE_THEME, INSPECT_LABEL, inspectPage, pageThemeLabel } from "./browserToolActs";
import { PageSizeButtons } from "./PageSizeButtons";
import { PickButton } from "./PickButton";
import { TOOLBAR_BTN } from "./toolbarButton";
import type { PagePick } from "./usePickInBrowser";

export interface BrowserToolsProps {
  id: string;
  /** No page is on show to use them on. */
  disabled: boolean;
  squeezed: number | null;
  pick: PagePick;
  dark: boolean;
  onToggleDark: () => void;
}

/** What the browser toolbar does to the page, side by side. */
export function BrowserTools({ id, disabled, squeezed, pick, dark, onToggleDark }: BrowserToolsProps) {
  return (
    <>
      <PageSizeButtons id={id} disabled={disabled} squeezed={squeezed} />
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
