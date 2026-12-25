import type { DesktopOs } from "@/lib/downloads";
import { KeyCombo } from "./key-combo";
import { REFERENCE_LIST } from "./reference-styles";

export type Shortcut = { id: string; label: string; description: string; keys: string };
export type ShortcutEntry = { id: string } & Record<DesktopOs, Omit<Shortcut, "id"> | null>;

export function ShortcutRows({ shortcuts }: { shortcuts: Shortcut[] }) {
  return (
    <ul className={REFERENCE_LIST}>
      {shortcuts.map(({ id, label, description, keys }) => (
        <li key={id} className="flex items-start justify-between gap-4 px-4 py-2.5">
          <span className="min-w-0">
            <span className="block font-medium text-gray-900 dark:text-gray-100">{label}</span>
            <span className="block text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
              {description}
            </span>
          </span>
          <span className="mt-0.5 max-w-[55%] shrink-0">
            <KeyCombo keys={keys} />
          </span>
        </li>
      ))}
    </ul>
  );
}
