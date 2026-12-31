import { create } from "zustand";
import { EventsEmit, EventsOn } from "../../bridge/runtime";
import { readLocalJson, writeLocalJson } from "../localJson";
import { REALM } from "../mirror";

// The tabs whose agent is read aloud each time it finishes, by their history
// key, which outlives the terminal.
const KEY = "lpm.read-aloud.tabs";
const EVENT = "read-aloud-tabs";
const KEPT = 200;

const asTabs = (stored: unknown): string[] | undefined =>
  Array.isArray(stored) ? stored.filter((tab): tab is string => typeof tab === "string") : undefined;

export const useAutoReadTabs = create<{ tabs: string[] }>(() => ({ tabs: readLocalJson(KEY, asTabs, []) }));

export function setAutoRead(tab: string, on: boolean): void {
  const rest = useAutoReadTabs.getState().tabs.filter((t) => t !== tab);
  const tabs = on ? [...rest, tab].slice(-KEPT) : rest;
  useAutoReadTabs.setState({ tabs });
  writeLocalJson(KEY, tabs);
  EventsEmit(EVENT, { window: REALM.id, tabs });
}

/** Follows what's picked in lpm's other windows. */
export function followAutoReadTabs(): void {
  EventsOn(EVENT, (told: { window: string; tabs: string[] }) => {
    if (told.window !== REALM.id) useAutoReadTabs.setState({ tabs: told.tabs });
  });
}
