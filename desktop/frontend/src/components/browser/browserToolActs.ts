import { InspectBrowser } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { isWindows } from "../../platform";

// WebView2 pages keep their own color scheme (browser.rs sets it on macOS only).
export const HAS_PAGE_THEME = !isWindows;

export const INSPECT_LABEL = "Inspect the page";

export const pageThemeLabel = (dark: boolean) => (dark ? "Switch browser to light" : "Switch browser to dark");

export function inspectPage(id: string): void {
  InspectBrowser(id).catch((err: unknown) => toast.error(String(err)));
}
