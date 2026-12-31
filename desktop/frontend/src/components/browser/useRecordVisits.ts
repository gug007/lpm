import { useEffect } from "react";
import { EventsOn } from "../../../bridge/runtime";
import { isWindows } from "../../platform";
import { nameVisit, recordVisit, unrecordVisit } from "../../visitedPages";

// How long after it opened a page gets its name. Later ones are often news,
// such as a count of messages that blinks.
const NAMED_WITHIN_MS = 5000;

/** Notes the pages the tab opens, for its project's address fields to suggest.
 *  A page that goes on to another without loading anew says so with its title. */
export function useRecordVisits(id: string, projectName: string): void {
  useEffect(() => {
    let at = "";
    let since = 0;
    const visit = (url: string) => {
      if (url === at || url === "about:blank") return;
      at = url;
      since = Date.now();
      recordVisit(projectName, url);
    };
    const stops = [
      EventsOn("browser-url-changed", (p?: { id: string; url: string }) => {
        if (p?.id === id && p.url) visit(p.url);
      }),
      EventsOn("browser-title-changed", (p?: { id: string; url: string; title?: string }) => {
        if (p?.id !== id || !p.url || !p.title) return;
        visit(p.url);
        if (Date.now() - since < NAMED_WITHIN_MS) nameVisit(projectName, p.url, p.title);
      }),
      // WebView2 goes to a page of its own at the address that failed.
      EventsOn("browser-failed", (p?: { id: string; url: string }) => {
        if (!isWindows || p?.id !== id || p.url !== at) return;
        at = "";
        unrecordVisit(projectName, p.url);
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [id, projectName]);
}
