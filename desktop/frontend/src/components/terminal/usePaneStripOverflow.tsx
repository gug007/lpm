import type { DependencyList, ReactNode, RefObject } from "react";
import { Columns2 } from "lucide-react";
import { ZapIcon } from "../icons";
import { ALL_SERVICES, filesTabLabel, terminalDisplayLabel, type TerminalInstance } from "../../paneTree";
import type { RailView } from "../../store/filesView";
import { STRIP_TAB_ATTR, useHiddenTabs } from "../../hooks/useHiddenTabs";
import type { PaneStatus } from "../../hooks/usePaneStatus";
import { serviceCrashed } from "../../serviceExit";
import { TabAgentState } from "../TabAgentState";
import { HiddenServiceState, type HiddenService } from "./HiddenServiceState";
import type { StripEntry } from "./TabOverflowChip";

// How far the overflow chip reaches in from a strip edge; a tab inside it is
// counted as hidden.
export const STRIP_EDGE_ZONE = 32;

export const ALL_STRIP_KEY = "all";
export const serviceStripKey = (name: string) => `svc:${name}`;
export const terminalStripKey = (id: string) => `tab:${id}`;

interface PaneStripOverflowOptions {
  scrollRef: RefObject<HTMLDivElement | null>;
  edges: { left: boolean; right: boolean };
  services: HiddenService[];
  tabs: TerminalInstance[];
  paneStatus?: PaneStatus;
  filesViews: Record<string, RailView>;
  tabIcon: (tab: TerminalInstance) => ReactNode;
  // Pass ALL_SERVICES for the All tab.
  onSelectService: (name: string) => void;
  onSelectTab: (index: number) => void;
  scrollIntoView: (tab: HTMLElement | null) => void;
  // Px of the strip its pinned tabs hold in place, which hides none of them.
  held?: number;
  deps: DependencyList;
}

// A pane's tab strip, as its overflow chips see it: the tabs past each edge,
// and how to bring one of them up.
export function usePaneStripOverflow({
  scrollRef,
  edges,
  services,
  tabs,
  paneStatus,
  filesViews,
  tabIcon,
  onSelectService,
  onSelectTab,
  scrollIntoView,
  held = 0,
  deps,
}: PaneStripOverflowOptions) {
  const hidden = useHiddenTabs(scrollRef, edges, STRIP_EDGE_ZONE, held, deps);

  const entry = (key: string): StripEntry | null => {
    if (key === ALL_STRIP_KEY) return { key, label: "All", icon: <Columns2 size={14} /> };
    const svc = services.find((s) => serviceStripKey(s.name) === key);
    if (svc) {
      return {
        key,
        label: svc.name,
        icon: <ZapIcon />,
        trailing: <HiddenServiceState service={svc} />,
        crashed: serviceCrashed(svc) && !svc.restarting,
      };
    }
    const tab = tabs.find((t) => terminalStripKey(t.id) === key);
    if (!tab) return null;
    const label = tab.kind === "files" ? filesTabLabel(tab, filesViews[tab.id] === "changes") : terminalDisplayLabel(tab);
    const agent = paneStatus?.agents.get(tab.id);
    const finished = agent ? undefined : paneStatus?.finished.get(tab.id);
    const shown = agent ?? finished;
    return {
      key,
      label,
      icon: tabIcon(tab),
      agent,
      trailing: shown && <TabAgentState status={shown} seen={!agent} className="pl-2 text-[10px]" />,
    };
  };

  const select = (key: string) => {
    if (key === ALL_STRIP_KEY) onSelectService(ALL_SERVICES);
    const svc = services.find((s) => serviceStripKey(s.name) === key);
    if (svc) onSelectService(svc.name);
    const index = tabs.findIndex((t) => terminalStripKey(t.id) === key);
    if (index >= 0) onSelectTab(index);
    // The tab may already be the active one, which no effect would scroll to.
    requestAnimationFrame(() =>
      scrollIntoView(
        scrollRef.current?.querySelector<HTMLElement>(`[${STRIP_TAB_ATTR}="${CSS.escape(key)}"]`) ?? null,
      ),
    );
  };

  return {
    left: hidden.left.flatMap((key) => entry(key) ?? []),
    right: hidden.right.flatMap((key) => entry(key) ?? []),
    select,
  };
}
