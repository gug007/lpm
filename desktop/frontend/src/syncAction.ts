import { count } from "./count";

export type SyncKind = "push" | "pull" | "sync";

export interface SyncAction {
  kind: SyncKind;
  label: string;
  // Beside the arrow alone, where there's no room for the word.
  short: string;
  title: string;
}

const commits = (n: number) => count(n, "commit", "commits");

// What catching up with the remote takes, named for what the click will do.
export function syncAction(ahead: number, behind: number): SyncAction | null {
  if (behind > 0 && ahead > 0) {
    return { kind: "sync", label: "Sync", short: "", title: `Pull ${commits(behind)}, then push ${ahead}` };
  }
  if (behind > 0) return { kind: "pull", label: `Pull ${behind}`, short: String(behind), title: `Pull ${commits(behind)}` };
  if (ahead > 0) return { kind: "push", label: `Push ${ahead}`, short: String(ahead), title: `Push ${commits(ahead)}` };
  return null;
}
