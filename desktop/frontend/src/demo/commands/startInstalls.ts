import { wait } from "../wait";
import { changed, project, type Project } from "./state";

// The packages cleaned in the demo, by project: the next Start "installs" them.
const cleaned = new Map<string, { at: number; freed: number }>();
const INSTALL_MS = 6000;

export function packagesCleaned(name: string, freed: number): void {
  if (freed > 0) cleaned.set(name, { at: Math.floor(Date.now() / 1000), freed });
}

/** Runs `start` for a project, once the packages it needs are back. */
export function installFirst(name: unknown, start: () => null): null | Promise<null> {
  const p = project(String(name));
  const gone = p && cleaned.get(p.name);
  return gone ? install(p, gone).then(start) : start();
}

async function install(p: Project, gone: { at: number; freed: number }): Promise<void> {
  p.installing = { command: "pnpm install", startedAt: Date.now(), cleaned: gone };
  changed();
  await wait(INSTALL_MS);
  cleaned.delete(p.name);
  p.installing = undefined;
}
