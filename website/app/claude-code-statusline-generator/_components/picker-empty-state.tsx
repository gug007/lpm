import { ArrowUp, Sparkles } from "lucide-react";
import type { Preset } from "./claude-items";

export function PickerEmptyState({
  starter,
  onStart,
}: {
  starter: Preset;
  onStart: (items: string[]) => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 px-4 py-6 text-center dark:border-gray-700">
      <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Your line is empty</p>
      <p className="mt-1 inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
        <ArrowUp className="h-3.5 w-3.5" aria-hidden />
        Pick a preset above, or add items below.
      </p>
      <div className="mt-3">
        <button
          type="button"
          onClick={() => onStart(starter.items)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gray-900 px-4 text-xs font-medium text-white transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          Start with {starter.label}
        </button>
      </div>
    </div>
  );
}
