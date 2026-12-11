const KBD = "rounded border border-gray-200 px-1 font-sans dark:border-gray-700";

export function SearchKeys({ enterHint }: { enterHint: string }) {
  return (
    <div className="hidden items-center gap-4 border-t border-gray-200 px-4 py-2.5 text-[11px] text-gray-500 sm:flex dark:border-gray-800 dark:text-gray-400">
      <span className="flex items-center gap-1.5">
        <kbd className={KBD}>↑</kbd>
        <kbd className={KBD}>↓</kbd>
        to move
      </span>
      <span className="flex items-center gap-1.5">
        <kbd className={KBD}>↵</kbd>
        {enterHint}
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        <kbd className={KBD}>esc</kbd>
        to close
      </span>
    </div>
  );
}
