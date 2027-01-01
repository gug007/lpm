import { useCallback, useEffect, useRef, useState } from "react";
import {
  BrowserBack,
  BrowserForward,
  BrowserReload,
  ClearSiteData,
  NavigateBrowser,
  OpenBrowser,
  SetBrowserTheme,
  StopBrowser,
} from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import type { BrowserDownload } from "../../browserDownloads";
import { browserStartUrl, forgetBrowserStartUrl, setBrowserStartUrl } from "../../browserStartUrls";
import { keptPageTaken, keptPageUrl, letPageGo } from "../../keptPages";
import { serverDown, serverName, serviceOf } from "../../localServer";
import { loopbackPort } from "../../loopback";
import { toast } from "../../notifications/toast";
import { peerSlugOf } from "../../peer/markers";
import { projectAddress } from "../../peer/projectPorts";
import { isWindows } from "../../platform";
import { useBrowserUrls } from "../../store/browserUrls";
import { isAddress, toTarget } from "../browserTarget";
import type { PageFailure } from "./pageFailure";
import { usePageFailure } from "./usePageFailure";
import { usePageLoading } from "./usePageLoading";
import { useServerWait } from "./useServerWait";
import { useServiceStopped } from "./useServiceStopped";

interface BrowserPageOptions {
  dark: boolean;
  /** The box the first page opens in. */
  place: () => { x: number; y: number; w: number; h: number };
}

/** The page of the browser tab `id`: its address, how its load went, and going
 *  somewhere else with it. */
export function useBrowserPage(id: string, projectName: string, { dark, place }: BrowserPageOptions) {
  // Set when the page is still open from before: the app's window reloaded, or
  // the tab was drawn anew in another pane.
  const [kept] = useState(() => keptPageUrl(id));
  const openedRef = useRef(kept !== undefined);
  const [opened, setOpened] = useState(kept !== undefined);
  const [address, setAddress] = useState(kept ?? "");
  const typing = useRef(false);
  // The page that's there, whatever was asked for since.
  const landed = useRef(kept ?? "");
  // Counts what was asked for, so an answer to anything before it is dropped.
  const turnRef = useRef(0);

  const [loading, endLoading] = usePageLoading(id);
  const { wait, up, hold, drop, dropStale, start } = useServerWait(projectName, (answered) => {
    if (answered.stale) void BrowserReload(id);
    else load(answered.target);
  });
  // A reload that fails leaves the page as it was, and StalePageLine says so.
  const failureCounts = useCallback(
    (failure: PageFailure) => loopbackPort(failure.url) === null || failure.url !== landed.current,
    [],
  );
  const [failure, clearFailure] = usePageFailure(id, failureCounts);

  // A page waited for has the area to itself; the one before it is out of sight.
  const waiting = wait !== null && !wait.stale;
  const onPage = opened && !waiting && failure === null;
  const own = useBrowserUrls((s) => s.urls[id]) ?? "";

  useServiceStopped(projectName, onPage && wait === null ? own || null : null, (service) =>
    hold({ target: own, typed: own, service, stale: true }),
  );

  useEffect(() => {
    keptPageTaken(id);
    if (kept !== undefined) useBrowserUrls.getState().setUrl(id, kept);
    return () => letPageGo(id);
  }, [id, kept]);

  useEffect(() => {
    if (openedRef.current) SetBrowserTheme(id, dark);
  }, [id, dark]);

  const showAt = useCallback(
    (url: string) => {
      if (!typing.current) setAddress(url);
      useBrowserUrls.getState().setUrl(id, url);
    },
    [id],
  );

  useEffect(
    () =>
      EventsOn("browser-url-changed", (p: { id: string; url: string }) => {
        if (p?.id === id && p.url && p.url !== "about:blank") {
          landed.current = p.url;
          showAt(p.url);
          dropStale();
        }
      }),
    [id, showAt, dropStale],
  );

  // An address that turned out to be a file leaves the page where it was.
  useEffect(
    () =>
      EventsOn("browser-download", (p?: BrowserDownload) => {
        if (p?.tab === id && p.phase === "started" && landed.current) showAt(landed.current);
      }),
    [id, showAt],
  );

  // A link can lead nowhere too.
  useEffect(() => {
    if (failure) showAt(failure.url);
  }, [failure, showAt]);

  useEffect(
    () => () => {
      turnRef.current++;
    },
    [],
  );

  const load = (target: string) => {
    forgetBrowserStartUrl(id);
    clearFailure();
    // Known before the page reports it, so a second link to the same server
    // finds this tab instead of opening another.
    useBrowserUrls.getState().setUrl(id, target);
    const failed = (err: unknown) => toast.error(`Couldn't open ${target}: ${err}`);
    if (openedRef.current) {
      NavigateBrowser(id, target).catch(failed);
      return;
    }
    const rect = place();
    openedRef.current = true;
    OpenBrowser(id, target, rect.x, rect.y, rect.w, rect.h).catch(failed);
    SetBrowserTheme(id, dark);
    setOpened(true);
  };

  const open = async (raw: string) => {
    const typed = raw.trim();
    const asked = toTarget(typed);
    if (!asked) return;
    if (!isAddress(asked)) {
      toast.error(`${typed} isn't an address lpm can open`);
      return;
    }
    const turn = ++turnRef.current;
    let target = asked;
    try {
      target = await projectAddress(projectName, asked);
    } catch (err) {
      if (turn === turnRef.current) toast.error(`Couldn't open ${asked}: ${err}`);
      return;
    }
    const down = await serverDown(projectName, target);
    if (turn !== turnRef.current) return;
    if (!down) {
      drop();
      load(target);
      return;
    }
    const service = serviceOf(projectName, target);
    if (service) {
      // A tab drawn anew in another pane goes on waiting there.
      if (!openedRef.current) setBrowserStartUrl(id, asked);
      hold({ target, typed, service: service.name, stale: false });
      return;
    }
    drop();
    toast.error(`Nothing is running at ${serverName(projectName, target)}`, {
      description: "Start its server, then open the address again.",
    });
  };

  /** Opens an address that wasn't typed. */
  const openAddress = (addr: string) => {
    typing.current = false;
    setAddress(addr);
    void open(addr);
  };

  // `fresh` is past the cache too.
  const reload = async (fresh = false) => {
    if (waiting) return void open(wait.typed);
    if (failure) return void open(failure.url);
    const url = useBrowserUrls.getState().urls[id];
    if (!openedRef.current || !url) return;
    const turn = ++turnRef.current;
    // A connected computer takes most of a second to say its server is up. The
    // page needn't wait for that where a failed reload leaves it as it was.
    const now = peerSlugOf(projectName) !== null && !isWindows;
    if (now) void BrowserReload(id, fresh);
    const down = await serverDown(projectName, url);
    if (turn !== turnRef.current) return;
    if (down) {
      hold({ target: url, typed: url, service: serviceOf(projectName, url)?.name ?? null, stale: true });
      return;
    }
    drop();
    if (!now) void BrowserReload(id, fresh);
  };

  /** Empties what the site on show keeps here, then loads the page again. */
  const clearSite = async () => {
    const turn = ++turnRef.current;
    try {
      await ClearSiteData(id);
    } catch (err) {
      toast.error(`Couldn't clear this site's data: ${err}`);
      return;
    }
    if (turn === turnRef.current) await reload(true);
  };

  const stopWaiting = () => {
    turnRef.current++;
    forgetBrowserStartUrl(id);
    drop();
    if (waiting) setAddress(own);
  };

  const back = () => {
    if (waiting) stopWaiting();
    // The page before the one that failed is still there, but on Windows, whose
    // engine went to a page of its own.
    if (failure && landed.current && !(isWindows && landed.current === failure.url)) {
      typing.current = false;
      clearFailure();
      showAt(landed.current);
      return;
    }
    void BrowserBack(id);
  };

  const forward = () => {
    if (waiting) stopWaiting();
    void BrowserForward(id);
  };

  const stop = () => {
    endLoading();
    void StopBrowser(id);
  };

  // A tab made for a page opens on it. Deferred a tick, and cancelled with the
  // effect, so a mount StrictMode undoes doesn't leave a webview it closed.
  useEffect(() => {
    const start = browserStartUrl(id);
    if (!start || openedRef.current) return;
    const timer = setTimeout(() => {
      forgetBrowserStartUrl(id);
      setAddress(start);
      void open(start);
    }, 0);
    return () => clearTimeout(timer);
  }, [id]);

  return {
    address,
    setAddress,
    typing,
    opened,
    onPage,
    /** The address of what's on show. */
    own: waiting ? wait.typed : own,
    loading,
    wait,
    waiting,
    up,
    failure,
    open,
    openAddress,
    reload,
    clearSite,
    start,
    stop,
    stopWaiting,
    back,
    forward,
  };
}
