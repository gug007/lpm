import { useCallback, useMemo, useRef, type ReactNode } from "react";
import { useSettingsEscape } from "../../hooks/useSettingsEscape";
import {
  buildSearchEntries,
  matchSettings,
  TAB_TITLES,
  visibleNavGroups,
  type SettingsNavGroup,
  type SettingsSearchEntry,
} from "../../settings-registry";
import { openDiskSettings } from "../../openDiskSettings";
import { openSitesFromSettings, sitesProject } from "../../openSitesPage";
import type { PeerClient } from "../../peer/usePeerState";
import type { SettingsMachine } from "../../settingsMachine";
import { searchHints } from "../../settingsSearchHits";
import { settingShortcutKeys } from "../../settingsShortcutKeys";
import { shortcutRequirementHint } from "../../shortcutRecord";
import { useAppStore, type SettingsTab, type View } from "../../store/app";
import { settingsReturnLabel, useSettingsReturn } from "../../store/settingsReturn";
import { NO_SETTINGS_SEARCH } from "../../store/settingsSearch";
import { GlobalConfigEditor } from "../GlobalConfigEditor";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { SettingsSearch } from "../SettingsSearch";
import { NAV_ICONS } from "./navIcons";
import { revealSettingsRow } from "./revealSettingsRow";
import { SettingsNav } from "./SettingsNav";
import { SettingsPageHeader } from "./SettingsPageHeader";
import { SettingsPanes } from "./SettingsPanes";
import { settingsSubpageParent } from "./SettingsSubpage";
import { SettingsTargetContext, type SettingsTarget } from "./settingsTarget";


const PAGE_SUBTITLES: Partial<Record<SettingsTab, string>> = {
  general: "How lpm looks, where new projects go, and how it stays up to date",
  notifications: "How lpm gets your attention when an agent or automation needs you",
  terminal: "How the built-in terminal looks, and what clicking a file path does",
  shortcuts: `Shortcuts with a pencil can be changed: click one, then press the new keys. ${shortcutRequirementHint()}`,
  agents: "Start agents, choose the model lpm writes with, and keep the sidebar tidy",
  accounts: "Your agent accounts and how much of each plan is left",
  generate: "Let agents in any terminal make images and audio with your own keys. Ask in plain words, such as “make a nano banana image of…” or “read this aloud as an mp3”",
  git: "Keep projects up to date, and choose how pull, push and fetch behave",
};

const NO_PEERS: readonly PeerClient[] = [];

// The page last open, unless the machine shown has no such page.
function shownTab(groups: SettingsNavGroup[], tab: SettingsTab): SettingsTab {
  const listed = groups.some((g) => g.items.some((item) => item.kind === "tab" && item.tab === tab));
  return listed ? tab : "general";
}

export function SettingsLayout({
  machine,
  target,
  notice,
  picker,
  subpage,
  peers = NO_PEERS,
  onNavigate,
}: {
  machine: SettingsMachine;
  /// Null until the machine's settings can be shown; `notice` says why meanwhile.
  target: SettingsTarget | null;
  notice?: ReactNode;
  picker: ReactNode;
  subpage?: ReactNode;
  peers?: readonly PeerClient[];
  onNavigate: (view: View) => void;
}) {
  const activeTab = useAppStore((s) => s.settingsTab);
  const setActiveTab = useAppStore((s) => s.setSettingsTab);
  const setView = useAppStore((s) => s.setView);
  const view = useAppStore((s) => s.view);
  const onGlobalConfig = view === "global-config";
  const subpageParent = settingsSubpageParent(view);
  const returnView = useSettingsReturn((s) => s.from);
  const { query, opened } = useAppStore((s) => s.settingsSearch);
  const setSearch = useAppStore((s) => s.setSettingsSearch);
  const searching = query.trim() !== "";
  const layout = useRef<HTMLDivElement>(null);

  const experimentalTTS = Boolean(target?.settings.experimentalTTS);
  const navGroups = useMemo(
    () => visibleNavGroups({ experimentalTTS }, machine),
    [experimentalTTS, machine],
  );
  const slug = machine.kind === "peer" ? machine.slug : "";
  const sitesIn = useAppStore((s) => sitesProject(s, slug, peers));
  const sitesLabel = useAppStore((s) => sitesIn && displayNameForProjectName(sitesIn, s.projects));
  const searchEntries = useMemo(
    () =>
      buildSearchEntries({
        experimentalTTS,
        machine,
        sitesProject: sitesIn && sitesLabel ? { name: sitesIn, label: sitesLabel } : undefined,
      }),
    [experimentalTTS, machine, sitesIn, sitesLabel],
  );
  const searchResults = useMemo(() => matchSettings(searchEntries, query), [searchEntries, query]);
  const hints = useMemo(() => searchHints(searchEntries), [searchEntries]);
  const settings = target?.settings;
  const keysOf = useCallback((entry: SettingsSearchEntry) => settingShortcutKeys(entry.id, settings), [settings]);
  const tab = shownTab(navGroups, activeTab);
  const openedEntry = searchEntries.find((entry) => entry.id === opened);
  const openedShows =
    openedEntry?.kind === "view"
      ? openedEntry.view === view
      : !onGlobalConfig && openedEntry?.tab === (subpageParent ?? tab);

  const selectTab = (next: SettingsTab) => {
    setActiveTab(next);
    if (onGlobalConfig || subpage) onNavigate("settings");
  };

  const activateEntry = (entry: SettingsSearchEntry) => {
    setSearch({ query, opened: entry.id });
    if (entry.kind === "view") {
      if (entry.view === "disk") openDiskSettings(slug, true);
      else if (entry.project) openSitesFromSettings(entry.project);
      else onNavigate(entry.view);
    } else {
      selectTab(entry.tab);
      // The nav widens as a search starts, which moves every row on the page: a
      // scroll begun before it is done stops at the wrong one.
      const widening = layout.current?.querySelector("nav")?.getAnimations?.() ?? [];
      void Promise.allSettled(widening.map((a) => a.finished)).then(() => revealSettingsRow(entry.id));
    }
  };

  const leave = () => setView(returnView);
  useSettingsEscape(searching ? () => setSearch(NO_SETTINGS_SEARCH) : leave);

  return (
    <div ref={layout} className="-mx-6 -mb-6 flex flex-1 overflow-hidden">
      <SettingsNav
        backLabel={settingsReturnLabel(returnView)}
        onBack={leave}
        picker={picker}
        groups={navGroups}
        activeTab={subpageParent ?? tab}
        activeView={onGlobalConfig ? view : undefined}
        searching={searching}
        search={
          <SettingsSearch
            query={query}
            onQueryChange={(next) => setSearch(next ? { query: next, opened } : NO_SETTINGS_SEARCH)}
            results={searchResults}
            hints={hints}
            openedId={openedShows ? opened : null}
            keysOf={keysOf}
            onActivate={activateEntry}
          />
        }
        onSelectTab={selectTab}
        onNavigate={onNavigate}
      />

      {subpage || onGlobalConfig ? (
        <div
          className={`settings-pane-in mx-auto flex min-h-0 w-full min-w-0 max-w-3xl flex-1 flex-col px-10 pt-8 ${
            subpage ? "" : "pb-8"
          }`}
        >
          {subpage ?? <GlobalConfigEditor machine={machine} />}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div key={tab} className="settings-pane-in mx-auto max-w-3xl px-10 pt-8 pb-10">
            <SettingsPageHeader
              icon={NAV_ICONS[tab]}
              title={TAB_TITLES[tab]}
              description={PAGE_SUBTITLES[tab]}
              machineName={machine.kind === "peer" ? machine.name : undefined}
            />
            {target ? (
              <SettingsTargetContext.Provider value={target}>
                <SettingsPanes tab={tab} onNavigate={onNavigate} />
              </SettingsTargetContext.Provider>
            ) : (
              notice
            )}
          </div>
        </div>
      )}
    </div>
  );
}
