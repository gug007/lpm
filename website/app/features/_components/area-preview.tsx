import { ChevronDown, ChevronRight } from "lucide-react";
import { featureId, jumpToFeature } from "./feature-id";

type Props = {
  areaId: string;
  highlights: string[];
  count: number;
  onShowAll: () => void;
};

const ROW =
  "flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[15px]";

export default function AreaPreview({ areaId, highlights, count, onShowAll }: Props) {
  return (
    <ul className="mx-4 divide-y divide-gray-100 border-t border-gray-100 pb-1 sm:hidden noscript:hidden dark:divide-gray-800 dark:border-gray-800">
      {highlights.map((title) => (
        <li key={title}>
          <button
            type="button"
            onClick={() => jumpToFeature(featureId(title), areaId, true)}
            className={`${ROW} text-gray-800 dark:text-gray-200`}
          >
            {title}
            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 dark:text-gray-500" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={onShowAll}
          className={`${ROW} font-semibold text-gray-900 dark:text-white`}
        >
          See all {count}
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </li>
    </ul>
  );
}
