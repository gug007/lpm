import type { ReactNode } from "react";
import { Check, PencilLine } from "lucide-react";
import type { Preset } from "./claude-items";

const sameItems = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

export function PresetButtons({
  presets,
  onPick,
  current,
  renderPreview,
}: {
  presets: Preset[];
  onPick: (items: string[]) => void;
  current: string[];
  renderPreview: (items: string[]) => ReactNode;
}) {
  const activeId = presets.find((preset) => sameItems(preset.items, current))?.id;
  return (
    <div>
      <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Start from a preset</p>
        {!activeId && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:border-gray-800 dark:text-gray-300">
            <PencilLine className="h-3 w-3" aria-hidden />
            Custom line
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {presets.map((preset) => {
          const active = preset.id === activeId;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(preset.items)}
              className={`group flex min-w-0 flex-col gap-1 rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 ${
                active
                  ? "border-gray-900 bg-gray-50 shadow-sm dark:border-gray-300 dark:bg-white/[0.05]"
                  : "border-gray-200 bg-background hover:border-gray-400 hover:shadow-sm dark:border-gray-800 dark:hover:border-gray-600"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {preset.label}
                </span>
                <span
                  aria-hidden
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors ${
                    active
                      ? "bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900"
                      : "border border-gray-300 group-hover:border-gray-500 dark:border-gray-700 dark:group-hover:border-gray-500"
                  }`}
                >
                  {active && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
              </span>
              <span className="text-xs leading-snug text-gray-500 dark:text-gray-400">
                {preset.description}
              </span>
              <span className="mt-auto block pt-1.5">{renderPreview(preset.items)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
