import { InspectBrowser } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { openPageOutside } from "../../peer/projectPorts";
import { isWindows } from "../../platform";
import { useBrowserUrls } from "../../store/browserUrls";

// WebView2 pages keep their own color scheme (browser.rs sets it on macOS only).
export const HAS_PAGE_THEME = !isWindows;

export const INSPECT_LABEL = "Inspect the page";

export const OUTSIDE_LABEL = "Open in your default browser";

export const pageThemeLabel = (dark: boolean) => (dark ? "Switch browser to light" : "Switch browser to dark");

export function inspectPage(id: string): void {
  InspectBrowser(id).catch((err: unknown) => toast.error(String(err)));
}

/** Opens the very address the tab shows. */
export function openOutside(id: string, projectName: string): void {
  const url = useBrowserUrls.getState().urls[id];
  if (url) void openPageOutside(projectName, url);
}
