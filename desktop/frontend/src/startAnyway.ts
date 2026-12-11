const KEY = "lpm:start-anyway:v1";

// What each project was started without, chosen with Start anyway, so the same
// things don't hold it back on every start. Anything new still does.
function load(): Record<string, string[]> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const saved: unknown = raw ? JSON.parse(raw) : {};
    return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function startedWithout(project: string): string[] {
  const ids = load()[project];
  return Array.isArray(ids) ? ids : [];
}

export function rememberStartAnyway(project: string, ids: string[]): void {
  try {
    const all = [...new Set([...startedWithout(project), ...ids])];
    window.localStorage.setItem(KEY, JSON.stringify({ ...load(), [project]: all }));
  } catch {
    /* a convenience only */
  }
}
