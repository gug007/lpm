import { resumableSessionOf } from "../../agentSession";
import type { TerminalInstance } from "../../paneTree";
import { pinnedCount } from "../../pinnedTabs";

/** Where a fork of `sourceId` opens in a pane's strip: right of it, past the
 *  forks of it already standing there and theirs. The first place after the
 *  pinned tabs for a pinned one. Null when the tab is gone. */
export function forkPlace(tabs: readonly TerminalInstance[], sourceId: string): number | null {
  const source = tabs.findIndex((t) => t.id === sourceId);
  if (source < 0) return null;
  const keys = new Set<string>();
  const sessions = new Set<string>();
  const follow = (tab: TerminalInstance) => {
    if (tab.historyKey) keys.add(tab.historyKey);
    const session = resumableSessionOf(tab)?.sessionId;
    if (session) sessions.add(session);
  };
  const isTheirs = ({ forkOf }: TerminalInstance) =>
    !!forkOf && (forkOf.tab ? keys.has(forkOf.tab) : !!forkOf.from && sessions.has(forkOf.from));

  follow(tabs[source]);
  let at = Math.max(source + 1, pinnedCount(tabs));
  while (at < tabs.length && isTheirs(tabs[at])) follow(tabs[at++]);
  return at;
}
