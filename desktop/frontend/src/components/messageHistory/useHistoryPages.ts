import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  HISTORY_PAGE_SIZE,
  MESSAGE_HISTORY_KEY,
  queryHistory,
  type HistoryCursor,
  type HistoryFilter,
} from "../../store/messageHistory";
import { foldRepeats } from "./historyRepeats";

export function useHistoryPages(filter: HistoryFilter, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: [MESSAGE_HISTORY_KEY, filter],
    queryFn: ({ pageParam }) => queryHistory(filter, pageParam),
    enabled,
    initialPageParam: null as HistoryCursor | null,
    getNextPageParam: (last) => {
      if (last.length !== HISTORY_PAGE_SIZE) return undefined;
      const { at, seq, machine } = last[last.length - 1];
      return { at, seq, machine };
    },
    // Collect abandoned search/scope permutations quickly instead of the 5-min default.
    gcTime: 60_000,
  });
  const items = useMemo(() => foldRepeats(query.data?.pages.flat() ?? []), [query.data]);
  return { query, items };
}
