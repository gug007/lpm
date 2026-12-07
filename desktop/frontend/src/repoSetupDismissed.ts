const KEY = "lpm:repo-setup:not-now:v1";

// "Not now" on a project's offer to use another tool's file, remembered per
// project and file so it doesn't come back each time the project opens.
function load(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

const id = (project: string, file: string) => `${project}\n${file}`;

export function repoSetupDismissed(project: string, file: string): boolean {
  return load().includes(id(project, file));
}

export function dismissRepoSetup(project: string, file: string): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...new Set([...load(), id(project, file)])]));
  } catch {
    /* a convenience only */
  }
}
