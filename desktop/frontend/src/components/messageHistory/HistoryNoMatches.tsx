import type { HistoryFilter } from "../../store/messageHistory";
import { SearchIcon } from "../icons";
import { HistoryEmpty } from "./HistoryEmpty";
import { elsewhereLabel } from "./elsewhereLabel";
import { searchTerms } from "./historySearch";
import { useHistoryPages } from "./useHistoryPages";

interface HistoryNoMatchesProps {
  // The search that found nothing.
  filter: HistoryFilter;
  onShowAll: () => void;
}

// Nothing in this project matches: the search "All projects" would run is made
// here, so its matches are counted as they'd be listed, and are there at once.
export function HistoryNoMatches({ filter, onShowAll }: HistoryNoMatchesProps) {
  const here = filter.scope === "project";
  const { query, items } = useHistoryPages({ ...filter, scope: "all" }, here);
  const nowhere = !here || (query.isSuccess && items.length === 0);
  const several = searchTerms(filter.search).length > 1;
  return (
    <HistoryEmpty
      icon={<SearchIcon />}
      title="No matching messages"
      hint={
        several
          ? nowhere
            ? "Nothing has all of these words. Try fewer of them."
            : "Nothing in this project has all of these words."
          : nowhere
            ? `Nothing matches “${filter.search}”. Try a different search.`
            : `Nothing in this project matches “${filter.search}”.`
      }
      action={
        here && items.length > 0
          ? { label: elsewhereLabel(items.length, query.hasNextPage), onClick: onShowAll }
          : undefined
      }
    />
  );
}
