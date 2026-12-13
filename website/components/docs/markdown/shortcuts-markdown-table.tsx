import { DOWNLOAD_OS_ORDER, OS_NAMES, type DesktopOs } from "@/lib/downloads";
import type { ShortcutEntry } from "../shortcut-rows";

type Column = { title: string; systems: DesktopOs[] };

const shownOn = (entry: ShortcutEntry, os: DesktopOs) =>
  entry[os] ? `${entry[os].keys}|${entry[os].label}` : "";

// One column per system, or one for systems whose keys all agree.
function columns(entries: ShortcutEntry[]): Column[] {
  const merged: Column[] = [];
  for (const os of DOWNLOAD_OS_ORDER) {
    const same = merged.find((column) =>
      entries.every((entry) => shownOn(entry, column.systems[0]) === shownOn(entry, os)),
    );
    if (same) same.systems.push(os);
    else merged.push({ title: "", systems: [os] });
  }
  return merged.map(({ systems }) => ({
    systems,
    title: systems.map((os) => OS_NAMES[os]).join(" and "),
  }));
}

export function ShortcutsMarkdownTable({ entries }: { entries: ShortcutEntry[] }) {
  const shown = columns(entries);
  return (
    <table>
      <thead>
        <tr>
          <th>Shortcut</th>
          <th>Description</th>
          {shown.map((column) => (
            <th key={column.title}>{column.title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const main = entry.macos ?? entry.windows ?? entry.linux;
          return (
            <tr key={entry.id}>
              <td>{main?.label}</td>
              <td>{main?.description}</td>
              {shown.map(({ title, systems }) => {
                const row = entry[systems[0]];
                return (
                  <td key={title}>
                    {row ? <kbd>{row.keys}</kbd> : "Not available"}
                    {row && row.label !== main?.label && ` (${row.label})`}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
