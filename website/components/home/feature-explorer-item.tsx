import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ShortcutLabel } from "@/components/shortcut-label";
import type { IndexItem } from "./feature-index-data";
import { FeatureShotImage } from "./feature-shot-image";

type Props = {
  item: IndexItem;
  selected: boolean;
  onSelect: (row: HTMLElement) => void;
};

export function FeatureExplorerItem({ item, selected, onSelect }: Props) {
  const { icon: Icon, title, shot, body, href, keys } = item;
  const detailsId = `feature-${shot}`;
  return (
    <li>
      <div
        className={`rounded-2xl transition-colors duration-200 ${
          selected
            ? "bg-gray-900 text-white dark:bg-white/[0.1]"
            : "text-gray-800 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/[0.05]"
        }`}
      >
        <button
          type="button"
          aria-expanded={selected}
          aria-controls={detailsId}
          onClick={(event) => onSelect(event.currentTarget)}
          className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 text-left"
        >
          <Icon
            className={`h-[18px] w-[18px] shrink-0 ${
              selected ? "text-white" : "text-gray-500 dark:text-gray-400"
            }`}
            aria-hidden
          />
          <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">
            {title}
          </span>
          {keys && (
            <kbd
              className={`hidden shrink-0 rounded-md border px-1.5 font-mono text-[10.5px] leading-[18px] sm:inline-block ${
                selected
                  ? "border-white/20 text-gray-300"
                  : "border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400"
              }`}
            >
              <ShortcutLabel mac={keys} />
            </kbd>
          )}
        </button>
        <div id={detailsId} hidden={!selected} className="px-4 pb-3.5 lg:pl-[46px]">
          <p className="text-sm leading-relaxed text-gray-300">{body}</p>
          <Link
            href={href}
            prefetch={false}
            className="group/link mt-1.5 inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline"
          >
            See how it works
            <span className="sr-only">: {title}</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 motion-safe:group-hover/link:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </div>
      </div>
      <FeatureShotImage id={shot} selected={selected} />
    </li>
  );
}
