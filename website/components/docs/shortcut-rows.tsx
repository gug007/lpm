import type { DesktopOs } from "@/lib/downloads";
import { KEYCAP, REFERENCE_LIST } from "./reference-styles";

type Shown = { label: string; description: string; keys: string };
export type ShortcutEntry = { id: string } & Record<DesktopOs, Shown | null>;

export function ShortcutRows({ entries, os }: { entries: ShortcutEntry[]; os: DesktopOs }) {
  const shown = entries.flatMap((entry) => (entry[os] ? [{ id: entry.id, ...entry[os] }] : []));
  return (
    <ul className={REFERENCE_LIST}>
      {shown.map(({ id, label, description, keys }) => (
        <li key={id} className="flex items-start justify-between gap-4 px-4 py-2.5">
          <span className="min-w-0">
            <span className="block font-medium text-gray-900 dark:text-gray-100">{label}</span>
            <span className="block text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
              {description}
            </span>
          </span>
          <kbd className={`${KEYCAP} mt-0.5 shrink-0 whitespace-nowrap`}>{keys}</kbd>
        </li>
      ))}
    </ul>
  );
}
