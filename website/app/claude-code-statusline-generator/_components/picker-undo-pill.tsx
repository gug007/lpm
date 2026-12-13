import { Undo2 } from "lucide-react";

export function PickerUndoPill({ label, onUndo }: { label: string; onUndo: () => void }) {
  return (
    <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-gray-900 text-xs text-gray-100 shadow-sm motion-safe:animate-[switcher-in_160ms_cubic-bezier(0.2,0.9,0.3,1)_both] dark:bg-gray-100 dark:text-gray-900">
      <span className="max-w-[7.5rem] truncate pl-3.5 sm:max-w-[12rem]">Removed {label}</span>
      <button
        type="button"
        onClick={onUndo}
        className="ml-1 inline-flex h-9 items-center gap-1 rounded-full px-3 font-semibold text-white hover:bg-white/10 dark:text-gray-900 dark:hover:bg-black/10"
      >
        <Undo2 className="h-3.5 w-3.5" aria-hidden />
        Undo
      </button>
    </span>
  );
}
