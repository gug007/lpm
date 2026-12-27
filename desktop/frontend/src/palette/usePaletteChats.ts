import { useEffect, useMemo, useState } from "react";
import { PaletteChatSearch } from "../../bridge/commands";
import { CHAT_SEARCH_MIN } from "../conversation/chatSearch";
import { isPeerName, peerSlugOf, prefixName } from "../peer/markers";
import { getProjectTerminals } from "../terminals";
import type { ProjectInfo } from "../types";
import type { PaletteChatHit } from "./sources/chats";

const WAIT_MS = 300;
const MAX_HITS = 40;

interface MachineSearch {
  hits: PaletteChatHit[];
}

/** Whether a project's chats are among those searched: an SSH project's live on
 *  its server, out of reach. */
export const chatsSearched = (project: Pick<ProjectInfo, "isRemote" | "archived">): boolean =>
  !project.isRemote && !project.archived;

// The projects each search goes to: this computer's in one call, and each
// connected computer's in one call of its own, which the router sends there.
export function searchGroups(projects: readonly ProjectInfo[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const project of projects) {
    if (!chatsSearched(project)) continue;
    const machine = peerSlugOf(project.name) ?? "";
    groups.set(machine, [...(groups.get(machine) ?? []), project.name]);
  }
  return [...groups.values()];
}

function ownHits(group: string[], result: MachineSearch | null): PaletteChatHit[] {
  const slug = peerSlugOf(group[0]);
  return (result?.hits ?? []).map((hit) => ({
    ...hit,
    projectName: slug && !isPeerName(hit.projectName) ? prefixName(slug, hit.projectName) : hit.projectName,
  }));
}

function visible(hit: PaletteChatHit): boolean {
  const hidden = getProjectTerminals(hit.projectName).hiddenSessions ?? [];
  return !hidden.includes(`${hit.provider}:${hit.sessionId}`);
}

// What every project's conversations said, asked for once typing stops for a
// moment and only while the Chats scope is open: reading transcripts is the
// palette's one costly search. A reply to older words is dropped.
export function usePaletteChats(
  projects: readonly ProjectInfo[],
  query: string,
  on: boolean,
): { hits: PaletteChatHit[]; searching: boolean } {
  const words = query.trim();
  const asked = on && words.length >= CHAT_SEARCH_MIN;
  const groups = useMemo(() => searchGroups(projects), [projects]);
  const groupsKey = groups.map((g) => g.join("\u0001")).join("\u0002");
  const [state, setState] = useState<{ words: string; hits: PaletteChatHit[] } | null>(null);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    const timer = setTimeout(() => {
      const calls = groups.map((group) =>
        (PaletteChatSearch(group, words) as Promise<MachineSearch>).then(
          (result) => ownHits(group, result),
          () => [] as PaletteChatHit[],
        ),
      );
      void Promise.all(calls).then((found) => {
        if (!live) return;
        const hits = found
          .flat()
          .filter(visible)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, MAX_HITS);
        setState({ words, hits });
      });
    }, WAIT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // groupsKey stands for groups: a new list of the same projects isn't a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, words, groupsKey]);
  const current = asked && state?.words === words ? state : null;
  return { hits: asked ? (current ?? state)?.hits ?? [] : [], searching: asked && !current };
}
