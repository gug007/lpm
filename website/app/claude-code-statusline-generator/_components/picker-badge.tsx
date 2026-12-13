export function PickerBadge({ children }: { children: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md bg-amber-100 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-400/10 dark:text-amber-300">
      {children}
    </span>
  );
}
