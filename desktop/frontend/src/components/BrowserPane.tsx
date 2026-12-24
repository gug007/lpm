import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  OpenBrowser,
  SetBrowserBounds,
  SetBrowserTheme,
  NavigateBrowser,
  BrowserBack,
  BrowserForward,
  BrowserReload,
  InspectBrowser,
  HideBrowser,
  LocalServerDown,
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
import { toTarget } from "./browserTarget";
import { browserStartUrl, forgetBrowserStartUrl } from "../browserStartUrls";
import { keptPageTaken, keptPageUrl, letPageGo } from "../keptPages";
import { ExternalBrowserPane } from "./ExternalBrowserPane";
import { BrowserServiceList, serviceAddress, type BrowserService } from "./BrowserServiceList";
import { PageErrorsButton } from "./browser/PageErrorsButton";
import { PageSizeButtons } from "./browser/PageSizeButtons";
import { PageWidthHandle } from "./browser/PageWidthHandle";
import { PickButton } from "./browser/PickButton";
import { ChevronLeftIcon, ChevronRightIcon, CodeIcon, RefreshIcon, SunIcon, MoonIcon, GlobeIcon } from "./icons";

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

  const width = useBrowserWidths((s) => s.widths[id]);
  const zoom = useInterfaceZoom((s) => s.zoom);
  const narrowed = opened && width !== undefined;

  const { shown, still, backing } = useLivePage(opened ? id : null, holeRef, active);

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
        }
      }),
    [id],
  );

  const open = async (raw: string) => {
    const asked = toTarget(raw);
    let target = asked;
    if (!target) return;
    try {
      target = await projectAddress(projectName, target);
    } catch (err) {
      toast.error(`Couldn't open ${target}: ${err}`);
      return;
    }
    if (await LocalServerDown(target, peerSlugOf(projectName) !== null).catch(() => false)) {
      toast.error(`Nothing is running at ${new URL(asked).host}`, {
        description: "Start its server, then open the address again.",
      });
      return;
    }
    // Known before the page reports it, so a second link to the same server
    // finds this tab instead of opening another.
    useBrowserUrls.getState().setUrl(id, target);
    if (openedRef.current) {
      NavigateBrowser(id, target);
      return;
    }
    const r = holeRef.current?.getBoundingClientRect();
    const rect = r ? toWindowPoints({ x: r.left, y: r.top, w: r.width, h: r.height }) : { x: 0, y: 0, w: 1, h: 1 };
    lastRectRef.current = rect;
    openedRef.current = true;
    OpenBrowser(id, target, rect.x, rect.y, rect.w, rect.h);
    SetBrowserTheme(id, darkRef.current);
    setOpened(true);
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

  const go = (e: FormEvent) => {
    e.preventDefault();
    typingRef.current = false;
    if (address.trim() || opened || !services[0]) void open(address);
    else openService(serviceAddress(services[0].port));
  };

  const navBtn =
    "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&>svg]:h-4 [&>svg]:w-4";

  // The content area mirrors the chosen BROWSER theme (not the app theme), so a
  // light browser shows a light surface here instead of the dark app background.
  const surface = dark ? "bg-[#1c1c1e]" : "bg-white";
  const badge = dark
    ? "border-white/10 bg-white/[0.06] text-white/55"
    : "border-black/10 bg-black/[0.04] text-black/45";
  const emptyTitle = dark ? "text-white/85" : "text-black/80";
  const emptySub = dark ? "text-white/45" : "text-black/45";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1.5">
        <button className={navBtn} onClick={() => BrowserBack(id)} title="Back" aria-label="Back">
          <ChevronLeftIcon />
        </button>
        <button className={navBtn} onClick={() => BrowserForward(id)} title="Forward" aria-label="Forward">
          <ChevronRightIcon />
        </button>
        <button className={navBtn} onClick={() => BrowserReload(id)} title="Reload" aria-label="Reload">
          <RefreshIcon />
        </button>
        <form onSubmit={go} className="min-w-0 flex-1">
          <input
            ref={inputRef}
            value={address}
            onChange={(e) => {
              typingRef.current = true;
              setAddress(e.target.value);
            }}
            onBlur={() => (typingRef.current = false)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="Search Google or enter a URL…"
            className="h-7 w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--text-muted)]/60"
          />
        </form>
        <PageErrorsButton id={id} projectName={projectName} />
        <PageSizeButtons id={id} disabled={!opened} />
        <PickButton id={id} projectName={projectName} shown={shown} disabled={!opened} className={navBtn} />
        <button
          className={`${navBtn} disabled:pointer-events-none disabled:opacity-40`}
          onClick={() => InspectBrowser(id).catch((err) => toast.error(String(err)))}
          disabled={!opened}
          title="Inspect the page"
          aria-label="Inspect the page"
        >
          <CodeIcon />
        </button>
        {/* WebView2 pages keep their own color scheme (browser.rs sets it on macOS only). */}
        {!isWindows && (
          <button
            className={navBtn}
            onClick={() =>
              setDark((d) => {
                const next = !d;
                void saveSettings({ browserTheme: next ? "dark" : "light" });
                return next;
              })
            }
            title={dark ? "Switch browser to light" : "Switch browser to dark"}
            aria-label="Toggle browser theme"
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </button>
        )}
      </div>
      {/* The native webview floats over this hole once a page is opened. Before
          that, and while it's parked, the React layer shows. */}
      <div ref={areaRef} className="flex min-h-0 flex-1 justify-center">
        <div
          ref={holeRef}
          className={`relative min-w-0 ${narrowed ? "shrink" : "flex-1"} ${surface}`}
          style={{ background: backing, width: narrowed ? width / zoom : undefined }}
        >
          {!opened ? (
            <div
              onClick={() => inputRef.current?.focus()}
              className={`absolute inset-0 flex cursor-text select-none flex-col items-center justify-center gap-4 px-6 text-center ${services.length > 0 ? emptyTitle : ""}`}
            >
              {services.length > 0 ? (
                <BrowserServiceList projectLabel={projectLabel} services={services} onOpen={openService} />
              ) : (
                <>
                  <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${badge} [&>svg]:h-7 [&>svg]:w-7`}>
                    <GlobeIcon />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className={`text-[15px] font-semibold tracking-tight ${emptyTitle}`}>
                      Search the web
                    </span>
                    <span className={`text-xs ${emptySub}`}>
                      Type a search or enter a web address to get started
                    </span>
                  </div>
                </>
              )}
            </div>
          ) : still ? (
            <img src={still} alt="" className="absolute inset-0 h-full w-full" />
          ) : (
            !shown && (
              <div className={`pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-3 ${emptySub}`}>
                <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${badge} [&>svg]:h-6 [&>svg]:w-6`}>
                  <GlobeIcon />
                </div>
                <span className={`text-xs font-medium tracking-wide ${emptyTitle}`}>{hostOf(address) || "New tab"}</span>
              </div>
            )
          )}
        </div>
        {narrowed && <PageWidthHandle id={id} pageRef={holeRef} />}
      </div>
    </div>
  );
}
