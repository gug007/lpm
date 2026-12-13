"use client";

import { useState } from "react";
import { CHIP, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import shortcuts from "@/lib/shortcuts-reference.json";
import { DOWNLOAD_OS_ORDER, OS_NAMES, type DesktopOs } from "@/lib/downloads";
import { detectedOs, usePlatform } from "@/lib/use-platform";
import { DocsHeading } from "./docs-heading";
import { ShortcutRows, type ShortcutEntry } from "./shortcut-rows";
import { CHANGEABLE_SHORTCUTS } from "./shortcuts-copy";

// Opens on the visitor's own system, and any other is one click away for
// someone writing instructions for a teammate.
export function ShortcutsTable() {
  const detected = detectedOs(usePlatform()) ?? "macos";
  const [picked, setPicked] = useState<DesktopOs | null>(null);
  const os = picked ?? detected;

  return (
    <div>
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

      {shortcuts.groups.map((group) => (
        <section key={group.id}>
          <DocsHeading id={group.id}>{group.title}</DocsHeading>
          <ShortcutRows entries={group.shortcuts as ShortcutEntry[]} os={os} />
        </section>
      ))}

      <DocsHeading id={CHANGEABLE_SHORTCUTS.id}>
        {CHANGEABLE_SHORTCUTS.title}
      </DocsHeading>
      <p className="mb-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
        {CHANGEABLE_SHORTCUTS.note}
      </p>
      <ShortcutRows entries={shortcuts.changeable as ShortcutEntry[]} os={os} />
    </div>
  );
}
