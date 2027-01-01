import type { KeyboardEvent, Ref } from "react";
import type { IndexGroup } from "./feature-index-data";

type Props = {
  group: IndexGroup;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
  ref: Ref<HTMLButtonElement>;
};

export function FeatureExplorerTab({
  group,
  selected,
  onSelect,
  onKeyDown,
  ref,
}: Props) {
  const { id, icon: Icon, title, items } = group;
  return (
    <button
      ref={ref}
      type="button"
      role="tab"
      id={`features-tab-${id}`}
      aria-controls={`features-panel-${id}`}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={`flex min-h-11 flex-auto shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 text-[13.5px] sm:flex-none sm:px-3.5 sm:text-sm font-semibold whitespace-nowrap transition-colors duration-200 lg:flex-auto ${
        selected
          ? "bg-white text-gray-900 shadow-sm ring-1 ring-black/5 dark:bg-gray-700 dark:text-white dark:ring-white/10"
          : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
      }`}
    >
      <Icon className="h-4 w-4 shrink-0 max-sm:hidden" aria-hidden />
      {title}
      <span
        className={`font-normal tabular-nums max-sm:sr-only ${
          selected ? "text-gray-500 dark:text-gray-300" : "text-gray-500 dark:text-gray-400"
        }`}
      >
        {items.length}
        <span className="sr-only"> features</span>
      </span>
    </button>
  );
}
