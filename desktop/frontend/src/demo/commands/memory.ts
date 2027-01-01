import type { MemorySession } from "../../types";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { originalName, seedData } from "./state";

// Each project's sessions, which its copies share.
const kept = new Map<string, MemorySession[]>();

const dirOf = (owner: string) => `~/.lpm/memory/${owner}`;

const titleOf = (content: string, name: string) => /^#\s+(.+)$/m.exec(content)?.[1].trim() ?? name;

const session = (owner: string, name: string, content: string, updatedAt: number): MemorySession => ({
  name,
  title: titleOf(content, name),
  path: `${dirOf(owner)}/${name}.md`,
  updatedAt,
  size: content.length,
  content,
});

const nowSecs = () => Math.floor(Date.now() / 1000);

function sessionsOf(owner: string): MemorySession[] {
  let sessions = kept.get(owner);
  if (!sessions) {
    sessions = (seedData().memory?.[owner] ?? []).map((m) =>
      session(owner, m.name, m.content, nowSecs() - Math.round(m.hoursAgo * 3600)),
    );
    kept.set(owner, sessions);
  }
  return sessions;
}

function keep(owner: string, sessions: MemorySession[]) {
  kept.set(owner, sessions);
  emitEvent("memory-changed", owner);
}

// When an automation's runs last saved their session in each of its projects.
export function savedMemory({ session }: { session: string }, targets: string[]) {
  const saved = targets.flatMap((project) => {
    const at = sessionsOf(originalName(project)).find((s) => s.name === session)?.updatedAt;
    return at === undefined ? [] : [{ project, at }];
  });
  return { session, saved };
}

export const memoryCommands: CommandMap = {
  read_memory_sessions: ({ project }) => {
    const owner = originalName(String(project));
    const sessions = [...sessionsOf(owner)].sort((a, b) => b.updatedAt - a.updatedAt);
    return { exists: sessions.length > 0, dir: dirOf(owner), sessions };
  },
  write_memory_session: ({ project, name, content }) => {
    const owner = originalName(String(project));
    const saved = session(owner, String(name), String(content), nowSecs());
    keep(owner, [saved, ...sessionsOf(owner).filter((s) => s.name !== saved.name)]);
    return null;
  },
  rename_memory_session: ({ project, name, newName }) => {
    const owner = originalName(String(project));
    keep(
      owner,
      sessionsOf(owner).map((s) => (s.name === name ? session(owner, String(newName), s.content, s.updatedAt) : s)),
    );
    return null;
  },
  delete_memory_session: ({ project, name }) => {
    const owner = originalName(String(project));
    keep(owner, sessionsOf(owner).filter((s) => s.name !== name));
    return null;
  },
};
