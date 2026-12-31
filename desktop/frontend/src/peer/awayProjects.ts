import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";
import type { ProjectInfo } from "../types";
import type { HostFolders } from "./hostFolders";
import type { PeerClient } from "./usePeerState";

// What each paired computer listed last, for its sidebar section to show dimmed
// while it is away. Kept apart from the app's own list on purpose: nothing that
// counts, starts, searches or notifies about projects may take these for real
// ones. On disk too, so lpm opening while a computer sleeps shows the same
// sidebar as one that was open when it fell asleep.
export type AwayProject = Pick<ProjectInfo, "name" | "root" | "label" | "parentName" | "worktree">;

export interface AwayList {
  projects: AwayProject[];
  folders?: HostFolders;
}

export interface AwayProjects {
  bySlug: Record<string, AwayList>;
  // The computers whose projects the app's own list has held since they last
  // connected. Until then a connected one still shows what it listed before.
  current: Record<string, true>;
}

const STORAGE_KEY = "lpm-peer-last-projects";

function accept(saved: unknown): Record<string, AwayList> | undefined {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return undefined;
  return Object.fromEntries(
    Object.entries(saved as Record<string, Partial<AwayList> | null>).flatMap(([slug, list]) =>
      Array.isArray(list?.projects) ? [[slug, list as AwayList]] : [],
    ),
  );
}

export const useAwayProjects = create<AwayProjects>(() => ({
  bySlug: readLocalJson(STORAGE_KEY, accept, {}),
  current: {},
}));

function save(bySlug: Record<string, AwayList>) {
  useAwayProjects.setState({ bySlug });
  writeLocalJson(STORAGE_KEY, bySlug);
}

function keep(slug: string, change: Partial<AwayList>) {
  const { bySlug } = useAwayProjects.getState();
  const before = bySlug[slug] ?? { projects: [] };
  const after = { ...before, ...change };
  if (slug in bySlug && JSON.stringify(before) === JSON.stringify(after)) return;
  save({ ...bySlug, [slug]: after });
}

export function rememberPeerProjects(slug: string, projects: ProjectInfo[]): void {
  keep(slug, {
    projects: projects.map(({ name, root, label, parentName, worktree }) => ({
      name,
      root,
      ...(label && { label }),
      ...(parentName && { parentName }),
      ...(worktree && { worktree }),
    })),
  });
}

export function rememberPeerFolders(slug: string, folders: HostFolders): void {
  keep(slug, { folders });
}

// Folding a folder of a computer that is away changes only what is shown here
// until it answers with its own layout.
export function toggleAwayFolder(slug: string, groupId: string): void {
  const folders = useAwayProjects.getState().bySlug[slug]?.folders;
  if (!folders) return;
  const groups = folders.groups.map((g) => (g.id === groupId ? { ...g, collapsed: !g.collapsed || undefined } : g));
  keep(slug, { folders: { ...folders, groups } });
}

let connected: ReadonlySet<string> = new Set();

// The paired computers as they are now: one no longer paired takes its list with
// it, and one that dropped has to list its projects again before they are live.
export function notePeers(peers: { slug: string; connected: boolean }[]): void {
  const { bySlug, current } = useAwayProjects.getState();
  connected = new Set(peers.filter((p) => p.connected).map((p) => p.slug));
  const paired = new Set(peers.map((p) => p.slug));
  const known = Object.entries(bySlug);
  const kept = known.filter(([slug]) => paired.has(slug));
  if (kept.length < known.length) save(Object.fromEntries(kept));
  const live = Object.keys(current).filter((slug) => connected.has(slug));
  if (live.length < Object.keys(current).length) {
    useAwayProjects.setState({ current: Object.fromEntries(live.map((slug) => [slug, true])) });
  }
}

// The computers with projects in the app's own list. One that has just dropped
// may still be in there until the next refresh, and doesn't count.
export function noteListed(slugs: Iterable<string>): void {
  const { current } = useAwayProjects.getState();
  const fresh = [...slugs].filter((slug) => connected.has(slug) && !current[slug]);
  if (fresh.length === 0) return;
  useAwayProjects.setState({ current: { ...current, ...Object.fromEntries(fresh.map((slug) => [slug, true])) } });
}

// The projects a computer that is away shows, dimmed. One paused here shows none
// at all: that is what pausing it is for. One that just connected keeps them
// until the live ones are in.
export function awayProjectsOf(
  peer: Pick<PeerClient, "slug" | "enabled" | "connected">,
  { bySlug, current }: AwayProjects,
): AwayProject[] {
  if (!peer.enabled || (peer.connected && current[peer.slug])) return [];
  return bySlug[peer.slug]?.projects ?? [];
}

// Whether a computer that is connected no longer has the project `name`: gone
// from its newest list, rather than not listed yet.
export function isGoneThere(away: AwayProjects, slug: string, name: string): boolean {
  const list = away.bySlug[slug];
  return list !== undefined && !list.projects.some((p) => p.name === name);
}
