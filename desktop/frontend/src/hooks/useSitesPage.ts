import { useCallback, useEffect, useRef, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { SitesPage } from "../../bridge/commands";
import { SITES_EVENT, type SitesPageData } from "../sites";

// How often the page looks again at whether the browser is open and how many
// agents use it, which no event announces.
const BROWSER_POLL_MS = 15_000;

// A project's Browser & sign-ins page, read again whenever lpm says its
// family's sites changed: a check, a sign-in by an agent or by hand, a login
// saved. Nothing is read while the page is hidden.
export function useSitesPage(project: string, visible = true) {
  const [data, setData] = useState<SitesPageData | null>(null);
  const [error, setError] = useState("");
  // The project family it belongs to, which names it in `sites-changed`.
  const owner = useRef<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const page = await SitesPage(project);
      owner.current = page.browser.project;
      setData(page);
      setError("");
    } catch (err) {
      setError(String(err));
    }
  }, [project]);

  useEffect(() => {
    if (!visible) return;
    void refresh();
    const poll = window.setInterval(
      () => document.hidden || void refresh(),
      BROWSER_POLL_MS,
    );
    const off = EventsOn(SITES_EVENT, (changed?: { project?: string }) => {
      const whose = changed?.project;
      if (!whose || !owner.current || whose === owner.current) void refresh();
    });
    return () => {
      window.clearInterval(poll);
      off();
    };
  }, [refresh, visible]);

  return { data, error, refresh };
}
