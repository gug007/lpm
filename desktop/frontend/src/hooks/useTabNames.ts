import { useTerminalTitles } from "../store/terminalTitles";

/** What to call each of a project's Claude tabs. New ones share a name until
 *  their conversation gets a title, so repeats say where the tab sits in the
 *  strip. */
export function tabNames(titles: Record<string, string> | undefined, ids: string[]): string[] {
  const order = Object.keys(titles ?? {});
  const names = ids.map((id) => titles?.[id] || "Claude");
  return names.map((name, i) =>
    names.filter((n) => n === name).length > 1 && order.includes(ids[i])
      ? `${name} · tab ${order.indexOf(ids[i]) + 1}`
      : name,
  );
}

export function useTabNames(projectName: string, ids: string[]): string[] {
  return tabNames(
    useTerminalTitles((s) => s.byProject[projectName]),
    ids,
  );
}
