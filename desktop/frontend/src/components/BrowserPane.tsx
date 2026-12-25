import { useEffect, useRef, useState } from "react";
import {
  OpenBrowser,
  SetBrowserBounds,
  SetBrowserTheme,
  NavigateBrowser,
  BrowserBack,
  BrowserForward,
  BrowserReload,
  HideBrowser,
  StopBrowser,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { useLivePage } from "../pageHoles/useLivePage";
import { useBrowserUrls } from "../store/browserUrls";
import { useBrowserWidths } from "../store/browserWidths";
import { getSettings, saveSettings } from "../store/settings";
import { isDarkTheme } from "../theme";
import { isLinux, isWindows } from "../platform";
import { toWindowPoints, useInterfaceZoom } from "../interfaceZoom";
import { toast } from "../notifications/toast";
import { peerSlugOf } from "../peer/markers";
import { projectAddress } from "../peer/projectPorts";
import { serverDown, serverName, serviceOf } from "../localServer";
import { isAddress, toTarget } from "./browserTarget";
import { browserStartUrl, forgetBrowserStartUrl, setBrowserStartUrl } from "../browserStartUrls";
import { keptPageTaken, keptPageUrl, letPageGo } from "../keptPages";
import type { BrowserService } from "../browserServices";
import { ExternalBrowserPane } from "./ExternalBrowserPane";
import { serviceAddress } from "./BrowserServiceList";
import { AddressField } from "./browser/AddressField";
import { BrowserStartPage } from "./browser/BrowserStartPage";
import { BrowserToolbar } from "./browser/BrowserToolbar";
import { PageWidthHandle } from "./browser/PageWidthHandle";
import { DARK_PAGE, LIGHT_PAGE } from "./browser/pageTones";
import { ParkedPage } from "./browser/ParkedPage";
import { StalePageLine } from "./browser/StalePageLine";
import { usePageLoading } from "./browser/usePageLoading";
import { usePickInBrowser } from "./browser/usePickInBrowser";
import { useServerWait } from "./browser/useServerWait";
import { useSqueezedWidth } from "./browser/useSqueezedWidth";
import { WaitingForService } from "./browser/WaitingForService";

export interface BrowserPaneProps {
  id: string;
  // A paired machine's project browses that machine's localhost.
  projectName: string;
  // What the project shows as, for the services it offers.
  projectLabel: string;
  active: boolean;
  // The project's services that are serving pages, offered before a page opens.
  services?: BrowserService[];
}

// Linux can't float a webview over the pane (see browser.rs), so pages open in
// the system browser there.
export const BrowserPane = isLinux ? ExternalBrowserPane : EmbeddedBrowserPane;

function hostOf(addr: string): string {
  try {
    return new URL(addr).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function EmbeddedBrowserPane({ id, projectName, projectLabel, active, services = [] }: BrowserPaneProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const holeRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Set when the page is still open from before: the app's window reloaded, or
  // the tab was drawn anew in another pane.
  const [kept] = useState(() => keptPageUrl(id));
  const openedRef = useRef(kept !== undefined);
  const lastRectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const [address, setAddress] = useState(kept ?? "");
  const typingRef = useRef(false);
  const [opened, setOpened] = useState(kept !== undefined);
  const [dark, setDark] = useState(() => {
    const remembered = getSettings().browserTheme;
    return remembered ? remembered === "dark" : isDarkTheme(getSettings().theme);
  });
  const darkRef = useRef(dark);
  darkRef.current = dark;

  const [loading, endLoading] = usePageLoading(id);
  // Counts what was asked for, so an answer to anything before it is dropped.
  const turnRef = useRef(0);
  const { wait, up, hold, drop, dropStale, start } = useServerWait(projectName, (answered) => {
    if (answered.stale) void BrowserReload(id);
    else load(answered.target);
  });
  // A page waited for has the area to itself; the one before it is out of sight.
  const waiting = wait !== null && !wait.stale;
  const onPage = opened && !waiting;
  const own = useBrowserUrls((s) => s.urls[id]) ?? "";

  const width = useBrowserWidths((s) => s.widths[id]);
  const zoom = useInterfaceZoom((s) => s.zoom);
  const narrowed = onPage && width !== undefined;
  const squeezed = useSqueezedWidth(holeRef, narrowed ? width : null);

  const { shown: onScreen, still, backing } = useLivePage(onPage ? id : null, holeRef, active);
  const shown = onScreen && !waiting;
  const pick = usePickInBrowser(id, projectName, shown);

  useEffect(() => {
    if (!opened) return; // lazy: no webview to place until the first navigation
    if (!shown) {
      HideBrowser(id);
      lastRectRef.current = null; // force a reposition on re-show (it's parked offscreen)
      return;
    }
    let raf = 0;
    const sync = () => {
      const el = holeRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const rect = toWindowPoints({ x: r.left, y: r.top, w: r.width, h: r.height });
      const last = lastRectRef.current;
      if (last && last.x === rect.x && last.y === rect.y && last.w === rect.w && last.h === rect.h) {
        return; // unchanged — skip the IPC (e.g. unrelated scrolling)
      }
      lastRectRef.current = rect;
      SetBrowserBounds(id, rect.x, rect.y, rect.w, rect.h);
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sync);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    if (holeRef.current) ro.observe(holeRef.current);
    // A narrowed page keeps its size as the pane around it changes, but not its place.
    if (areaRef.current) ro.observe(areaRef.current);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true); // capture: any scroll container
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [opened, shown, id]);

  useEffect(() => {
    keptPageTaken(id);
    if (kept !== undefined) useBrowserUrls.getState().setUrl(id, kept);
    return () => letPageGo(id);
  }, [id, kept]);

  useEffect(() => {
    if (openedRef.current) SetBrowserTheme(id, dark);
  }, [id, dark]);

  useEffect(() => {
    if (active && !opened) inputRef.current?.focus();
  }, [active, opened]);

  useEffect(
    () =>
      EventsOn("browser-url-changed", (p: { id: string; url: string }) => {
        if (p?.id === id && p.url && p.url !== "about:blank") {
          if (!typingRef.current) setAddress(p.url);
          useBrowserUrls.getState().setUrl(id, p.url);
          dropStale();
        }
      }),
    [id, dropStale],
  );

  useEffect(
    () => () => {
      turnRef.current++;
    },
    [],
  );

  const load = (target: string) => {
    forgetBrowserStartUrl(id);
    // Known before the page reports it, so a second link to the same server
    // finds this tab instead of opening another.
    useBrowserUrls.getState().setUrl(id, target);
    const failed = (err: unknown) => toast.error(`Couldn't open ${target}: ${err}`);
    if (openedRef.current) {
      NavigateBrowser(id, target).catch(failed);
      return;
    }
    const r = holeRef.current?.getBoundingClientRect();
    const rect = r ? toWindowPoints({ x: r.left, y: r.top, w: r.width, h: r.height }) : { x: 0, y: 0, w: 1, h: 1 };
    lastRectRef.current = rect;
    openedRef.current = true;
    OpenBrowser(id, target, rect.x, rect.y, rect.w, rect.h).catch(failed);
    SetBrowserTheme(id, darkRef.current);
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
    if (service?.up) {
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

  const reload = async () => {
    if (waiting) return void open(wait.typed);
    const url = useBrowserUrls.getState().urls[id];
    if (!openedRef.current || !url) return;
    const turn = ++turnRef.current;
    // A connected computer takes most of a second to say its server is up. The
    // page needn't wait for that where a failed reload leaves it as it was.
    const now = peerSlugOf(projectName) !== null && !isWindows;
    if (now) void BrowserReload(id);
    const down = await serverDown(projectName, url);
    if (turn !== turnRef.current) return;
    if (down) {
      hold({ target: url, typed: url, service: serviceOf(projectName, url)?.name ?? null, stale: true });
      return;
    }
    drop();
    if (!now) void BrowserReload(id);
  };

  const stopWaiting = () => {
    turnRef.current++;
    forgetBrowserStartUrl(id);
    drop();
    if (waiting) setAddress(own);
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

  const openService = (addr: string) => {
    setAddress(addr);
    void open(addr);
  };

  const go = () => {
    typingRef.current = false;
    if (address.trim() || opened || !services[0]) void open(address);
    else openService(serviceAddress(services[0].port));
  };

  const step = (move: (id: string) => Promise<unknown>) => () => {
    if (waiting) stopWaiting();
    void move(id);
  };

  const toggleDark = () => {
    void saveSettings({ browserTheme: dark ? "light" : "dark" });
    setDark(!dark);
  };

  const tones = dark ? DARK_PAGE : LIGHT_PAGE;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BrowserToolbar
        id={id}
        projectName={projectName}
        loading={onPage ? loading : null}
        onBack={step(BrowserBack)}
        onForward={step(BrowserForward)}
        onReload={() => void reload()}
        onStop={stop}
        disabled={!onPage}
        squeezed={squeezed}
        pick={pick}
        dark={dark}
        onToggleDark={toggleDark}
      >
        <AddressField
          inputRef={inputRef}
          value={address}
          own={waiting ? wait.typed : own}
          onType={(text) => {
            typingRef.current = true;
            setAddress(text);
          }}
          onRestore={() => {
            typingRef.current = false;
            setAddress(waiting ? wait.typed : own);
          }}
          onLeave={() => (typingRef.current = false)}
          onGo={go}
        />
      </BrowserToolbar>
      {wait?.stale && (
        <StalePageLine
          server={serverName(projectName, wait.target)}
          service={wait.service}
          up={up}
          onStart={() => void start()}
          onCancel={stopWaiting}
        />
      )}
      {/* The native webview floats over this hole once a page is opened. Before
          that, and while it's parked, the React layer shows. */}
      <div ref={areaRef} className="flex min-h-0 flex-1 justify-center">
        <div
          ref={holeRef}
          className={`relative min-w-0 ${narrowed ? "shrink" : "flex-1"} ${tones.surface}`}
          style={{ background: backing, width: narrowed ? width / zoom : undefined }}
        >
          {waiting ? (
            <WaitingForService
              service={wait.service ?? ""}
              server={serverName(projectName, wait.target)}
              up={up}
              tones={tones}
              onStart={() => void start()}
              onCancel={stopWaiting}
            />
          ) : !opened ? (
            <BrowserStartPage
              projectLabel={projectLabel}
              services={services}
              tones={tones}
              onOpen={openService}
              onFocusAddress={() => inputRef.current?.focus()}
            />
          ) : still ? (
            <img src={still} alt="" className="absolute inset-0 h-full w-full" />
          ) : (
            !shown && <ParkedPage site={hostOf(address)} tones={tones} />
          )}
        </div>
        {narrowed && <PageWidthHandle id={id} pageRef={holeRef} />}
      </div>
    </div>
  );
}
