"use client";

import { useState } from "react";
import { CHIP, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { FilterField } from "@/components/filter-field";
import shortcuts from "@/lib/shortcuts-reference.json";
import { DOWNLOAD_OS_ORDER, OS_NAMES, type DesktopOs } from "@/lib/downloads";
import { detectedOs, usePlatform } from "@/lib/use-platform";
import { DocsHeading } from "./docs-heading";
import { matchesShortcut } from "./shortcut-keys";
import { ShortcutRows, type ShortcutEntry } from "./shortcut-rows";
import { CHANGEABLE_SHORTCUTS } from "./shortcuts-copy";

type Group = { id: string; title: string; note?: string; shortcuts: ShortcutEntry[] };

const GROUPS: Group[] = [
  ...(shortcuts.groups as Group[]),
  { ...CHANGEABLE_SHORTCUTS, shortcuts: shortcuts.changeable as ShortcutEntry[] },
];

// Opens on the visitor's own system, and any other is one click away for
// someone writing instructions for a teammate.
export function ShortcutsTable() {
  const detected = detectedOs(usePlatform()) ?? "macos";
  const [picked, setPicked] = useState<DesktopOs | null>(null);
  const [query, setQuery] = useState("");
  const os = picked ?? detected;

  const groups = GROUPS.map((group) => ({
    ...group,
    shown: group.shortcuts.flatMap((entry) => {
      const shortcut = entry[os];
      return shortcut && matchesShortcut(query, shortcut)
        ? [{ ...shortcut, id: entry.id }]
        : [];
    }),
  })).filter((group) => group.shown.length > 0);
  const count = groups.reduce((sum, group) => sum + group.shown.length, 0);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <FilterField
          label="Filter the shortcuts by name or key"
          placeholder={`Filter, like “split” or ${os === "macos" ? "⌘D" : "Ctrl+S"}`}
          value={query}
          onValue={setQuery}
          className="min-w-0 sm:flex-1"
        />
        <div role="group" aria-label="Show the keys for" className="flex flex-wrap gap-2">
          {DOWNLOAD_OS_ORDER.map((system) => (
            <button
              key={system}
              type="button"
              aria-pressed={system === os}
              onClick={() => setPicked(system)}
              className={`${CHIP} ${system === os ? CHIP_ON : CHIP_OFF}`}
            >
              {OS_NAMES[system]}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">
        {query.trim() && `${count} ${count === 1 ? "shortcut" : "shortcuts"}`}
      </p>

      {groups.map(({ id, title, note, shown }) => (
        <section key={id}>
          <DocsHeading id={id}>{title}</DocsHeading>
          {note && (
            <p className="mb-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              {note}
            </p>
          )}
          <ShortcutRows shortcuts={shown} />
        </section>
      ))}

      {count === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400">
          No {OS_NAMES[os]} shortcut matches “{query.trim()}”.{" "}
          <button
            type="button"
            onClick={() => setQuery("")}
            className="cursor-pointer font-medium text-gray-900 underline underline-offset-4 dark:text-white"
          >
            Show all of them
          </button>
        </div>
      )}
    </div>
  );
}
