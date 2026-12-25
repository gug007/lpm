import type { DiffRowState } from "./diffPoolRows";

type PatchRow = (path: string, patch: Partial<DiffRowState>) => void;

export type DiffFailures = ReturnType<typeof createDiffFailures>;

const NO_ANSWER = "Nothing came back for this file";

function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return message.trim() || NO_ANSWER;
}

// The files whose diff couldn't be read. Each waits for Try again, or for word
// that something changed, rather than being read again on every scroll frame.
// Its row says so until a read of it succeeds.
export function createDiffFailures(patchRow: PatchRow) {
  const waiting = new Set<string>();
  const shown = new Set<string>();
  return {
    isWaiting: (path: string) => waiting.has(path),
    fail(path: string, error: unknown) {
      waiting.add(path);
      shown.add(path);
      patchRow(path, { failure: messageOf(error), retrying: false });
    },
    loaded(path: string) {
      waiting.delete(path);
      if (shown.delete(path)) patchRow(path, { failure: undefined, retrying: false });
    },
    retry(path: string) {
      waiting.delete(path);
      patchRow(path, { retrying: true });
    },
    /** Lets the waiting files `match` picks be read again; true when any was. */
    release(match: (path: string) => boolean = () => true): boolean {
      let any = false;
      for (const path of [...waiting]) if (match(path)) any = waiting.delete(path) || any;
      return any;
    },
    /** Forgets the files `listed` no longer has, and returns them. */
    prune(listed: ReadonlySet<string>): string[] {
      const gone = [...shown].filter((path) => !listed.has(path));
      for (const path of gone) {
        waiting.delete(path);
        shown.delete(path);
      }
      return gone;
    },
  };
}
