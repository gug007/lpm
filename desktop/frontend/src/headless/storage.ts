import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// localStorage kept on disk, as a browser keeps it: what the app saves there
// (the project last shown, which panels were open) outlives a restart. Saved a
// moment after it changes, so a burst of writes is one save and an idle page
// does nothing.
const SAVE_MS = 2_000;
const nodeSetTimeout = globalThis.setTimeout;
const nodeClearTimeout = globalThis.clearTimeout;

function snapshot(): string {
  const items: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key !== null) items[key] = localStorage.getItem(key) ?? "";
  }
  return JSON.stringify(items);
}

/** Loads what was saved, and returns what saves a change still waiting. */
export function keepStorage(path: string): () => void {
  try {
    const items = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    for (const [key, value] of Object.entries(items)) {
      if (typeof value === "string") localStorage.setItem(key, value);
    }
  } catch {}
  const write = () => {
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(`${path}.tmp`, snapshot(), { mode: 0o600 });
      renameSync(`${path}.tmp`, path);
    } catch (e) {
      console.error(`page: could not save its storage: ${String(e)}`);
    }
  };
  let due: ReturnType<typeof nodeSetTimeout> | null = null;
  const changed = () => {
    if (due) return;
    due = nodeSetTimeout(() => {
      due = null;
      write();
    }, SAVE_MS);
    due.unref();
  };
  for (const name of ["setItem", "removeItem", "clear"] as const) {
    const original = localStorage[name].bind(localStorage) as (...args: string[]) => void;
    Object.defineProperty(localStorage, name, {
      configurable: true,
      value: (...args: string[]) => {
        original(...args);
        changed();
      },
    });
  }
  return () => {
    if (!due) return;
    nodeClearTimeout(due);
    due = null;
    write();
  };
}
