import { readLocalJson, writeLocalJson } from "./localJson";

const KEY = "lpm:start-anyway:v1";

const asRecord = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, string[]>) : undefined;

// What each project was started without, chosen with Start anyway, so the same
// things don't hold it back on every start. Anything new still does.
const load = () => readLocalJson(KEY, asRecord, {});

export function startedWithout(project: string): string[] {
  const ids = load()[project];
  return Array.isArray(ids) ? ids : [];
}

export function rememberStartAnyway(project: string, ids: string[]): void {
  writeLocalJson(KEY, { ...load(), [project]: [...new Set([...startedWithout(project), ...ids])] });
}
