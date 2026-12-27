import { forkSourceOf } from "./conversation/forkMarks";
import { resumableSessionOf } from "./agentSession";
import type { TerminalInstance } from "./paneTree";

type Tabs = readonly TerminalInstance[];

// The tab a fork came from, while it is still among `tabs`.
function sourceTabOf(tab: TerminalInstance, tabs: Tabs): TerminalInstance | undefined {
  const { forkOf } = tab;
  if (!forkOf) return undefined;
  if (forkOf.tab) return tabs.find((t) => t !== tab && t.historyKey === forkOf.tab);
  const from = forkSourceOf(tab);
  return from ? tabs.find((t) => t !== tab && resumableSessionOf(t)?.sessionId === from) : undefined;
}

// What a conversation, its forks and their forks have in common, whether or not
// the tab they all came from is still open.
function familyOf(tab: TerminalInstance, tabs: Tabs): string {
  const seen = new Set([tab]);
  let at = tab;
  for (let source = sourceTabOf(at, tabs); source && !seen.has(source); source = sourceTabOf(at, tabs)) {
    seen.add(source);
    at = source;
  }
  return at.forkOf?.root ?? at.forkOf?.tab ?? forkSourceOf(at) ?? at.historyKey ?? at.id;
}

/** The number each fork among a project's tabs shows, by terminal id: the one
 *  it was made with, or the next free one of its conversation for a fork from
 *  before they had any. */
export function forkNumbers(tabs: Tabs): Record<string, number> {
  const numbers: Record<string, number> = {};
  const taken = new Map<string, Set<number>>();
  const claim = (family: string, tab: TerminalInstance, n: number): boolean => {
    const used = taken.get(family) ?? new Set<number>();
    if (used.has(n)) return false;
    taken.set(family, used.add(n));
    numbers[tab.id] = n;
    return true;
  };
  for (const tab of tabs) if (tab.hostFork) numbers[tab.id] = tab.hostFork;
  const forks = tabs
    .filter((t) => t.forkOf && !t.hostFork)
    .sort((a, b) => a.forkOf!.at - b.forkOf!.at);
  const unnumbered = forks
    .map((tab) => ({ tab, family: familyOf(tab, tabs) }))
    .filter(({ tab, family }) => !tab.forkOf!.n || !claim(family, tab, tab.forkOf!.n));
  for (const { tab, family } of unnumbered) {
    let n = 1;
    while (!claim(family, tab, n)) n++;
  }
  return numbers;
}

/** What a new fork of `source` keeps to be told apart by: its number and the
 *  conversation it counts for. */
export function nextFork(source: TerminalInstance, tabs: Tabs): { n: number; root: string } {
  const root = familyOf(source, tabs);
  const numbers = forkNumbers(tabs);
  const taken = tabs.filter((t) => t.id in numbers && familyOf(t, tabs) === root).map((t) => numbers[t.id]);
  return { n: Math.max(0, ...taken) + 1, root };
}
