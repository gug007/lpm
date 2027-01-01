import { useEffect, useRef, useState } from "react";
import { usePageHoles } from "../pageHoles/pageHoles";
import { useLivePage } from "../pageHoles/useLivePage";
import { useBrowserWidths } from "../store/browserWidths";
import { getSettings, saveSettings } from "../store/settings";
import { isDarkTheme } from "../theme";
import { isLinux } from "../platform";
import { useInterfaceZoom } from "../interfaceZoom";
import { serverName } from "../localServer";
import { openPageOutside } from "../peer/projectPorts";
import type { BrowserService } from "../browserServices";
import { ExternalBrowserPane } from "./ExternalBrowserPane";
import { serviceAddress } from "./BrowserServiceList";
import { AddressField } from "./browser/AddressField";
import { BrowserStartPage } from "./browser/BrowserStartPage";
import { BrowserToolbar } from "./browser/BrowserToolbar";
import { FailedPage } from "./browser/FailedPage";
import { PageFindBar } from "./browser/PageFindBar";
import { PageWidthHandle } from "./browser/PageWidthHandle";
import { DARK_PAGE, LIGHT_PAGE } from "./browser/pageTones";
import { ParkedPage } from "./browser/ParkedPage";
import { SiteButton } from "./browser/SiteButton";
import { StalePageLine } from "./browser/StalePageLine";
import { useBrowserKeys } from "./browser/useBrowserKeys";
import { useBrowserPage } from "./browser/useBrowserPage";
import { usePageFind } from "./browser/usePageFind";
import { usePageFit } from "./browser/usePageFit";
import { usePagePlace } from "./browser/usePagePlace";
import { useZoomedPage } from "./browser/usePageZoom";
import { usePickInBrowser } from "./browser/usePickInBrowser";
import { useRecordVisits } from "./browser/useRecordVisits";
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
  const [dark, setDark] = useState(() => {
    const remembered = getSettings().browserTheme;
    return remembered ? remembered === "dark" : isDarkTheme(getSettings().theme);
  });

  const placeRef = useRef(() => ({ x: 0, y: 0, w: 1, h: 1 }));
  const page = useBrowserPage(id, projectName, { dark, place: () => placeRef.current() });
  const { address, setAddress, typing, opened, onPage, own, wait, waiting, up, failure } = page;

  const width = useBrowserWidths((s) => s.widths[id]);
  const zoom = useInterfaceZoom((s) => s.zoom);
  const narrowed = onPage && width !== undefined;
  const fit = usePageFit(holeRef, narrowed ? width : null);
  const pageZoom = useZoomedPage(id, { projectName, url: own, opened, fit });
  const find = usePageFind(id, onPage);
  useBrowserKeys(id, (key) => {
    if (key === "find") find.open();
    else if (onPage) pageZoom.step(key === "zoomIn" ? 1 : key === "zoomOut" ? -1 : 0);
  });

  const overPage = usePageHoles((s) => s.cuts);
  const { shown: onScreen, still, backing } = useLivePage(onPage ? id : null, holeRef, active);
  const shown = onScreen && !waiting && failure === null;
  const pick = usePickInBrowser(id, projectName, shown);
  useRecordVisits(id, projectName);
  placeRef.current = usePagePlace(id, { holeRef, areaRef, opened, shown });

  useEffect(() => {
    if (active && !opened) inputRef.current?.focus();
  }, [active, opened]);

  const go = () => {
    typing.current = false;
    if (address.trim() || opened || !services[0]) void page.open(address);
    else page.openAddress(serviceAddress(services[0].port));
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
        loading={onPage ? page.loading : null}
        onBack={page.back}
        onForward={page.forward}
        onReload={() => void page.reload()}
        onStop={page.stop}
        disabled={!onPage}
        fit={fit}
        zoom={pageZoom}
        pick={pick}
        dark={dark}
        onToggleDark={toggleDark}
      >
        <AddressField
          projectName={projectName}
          services={services}
          inputRef={inputRef}
          value={address}
          own={own}
          onType={(text) => {
            typing.current = true;
            setAddress(text);
          }}
          onRestore={() => {
            typing.current = false;
            setAddress(own);
          }}
          onLeave={() => (typing.current = false)}
          onGo={go}
          onOpen={page.openAddress}
          site={
            onPage && own && <SiteButton projectName={projectName} url={own} onClear={() => void page.clearSite()} />
          }
        />
      </BrowserToolbar>
      {wait?.stale && (
        <StalePageLine
          server={serverName(projectName, wait.target)}
          service={wait.service}
          up={up}
          onStart={() => void page.start()}
          onCancel={page.stopWaiting}
        />
      )}
      {/* The native webview floats over this hole once a page is opened. Before
          that, and while it's parked, the React layer shows. */}
      {find.request > 0 && !overPage && <PageFindBar find={find} over={false} shown={shown} />}
      <div ref={areaRef} className="relative flex min-h-0 flex-1 justify-center">
        {find.request > 0 && overPage && <PageFindBar find={find} over shown={shown} />}
        <div
          ref={holeRef}
          className={`relative min-w-0 ${narrowed ? "shrink" : "flex-1"} ${tones.surface}`}
          style={{ background: backing, width: narrowed ? width / zoom : undefined }}
        >
          {waiting && wait ? (
            <WaitingForService
              key={wait.target}
              projectName={projectName}
              service={wait.service ?? ""}
              server={serverName(projectName, wait.target)}
              up={up}
              tones={tones}
              onStart={() => void page.start()}
              onCancel={page.stopWaiting}
            />
          ) : failure ? (
            <FailedPage
              failure={failure}
              site={serverName(projectName, failure.url)}
              tones={tones}
              onRetry={() => void page.reload()}
              onOutside={() => void openPageOutside(projectName, failure.url)}
              onOpen={page.openAddress}
            />
          ) : !opened ? (
            <BrowserStartPage
              projectLabel={projectLabel}
              services={services}
              tones={tones}
              onOpen={page.openAddress}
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
