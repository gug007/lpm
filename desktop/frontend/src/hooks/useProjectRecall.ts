import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { ComposerHistoryEntry } from "../store/composerDrafts";
import { MESSAGE_HISTORY_KEY, recallHistory } from "../store/messageHistory";

// The project's sent prompts ↑ reaches past this terminal's own. Kept current in
// the query cache (every send refetches it) without re-rendering the composer,
// and read when ↑ is pressed. A guest at a shared tab gets none of them.
export function useProjectRecall(projectName: string, enabled: boolean): () => ComposerHistoryEntry[] {
  const client = useQueryClient();
  const queryKey = useMemo(() => [MESSAGE_HISTORY_KEY, "recall", projectName], [projectName]);
  useQuery({
    queryKey,
    queryFn: async (): Promise<ComposerHistoryEntry[]> =>
      (await recallHistory(projectName)).map(({ text, images }) => ({ text, images })),
    enabled,
    notifyOnChangeProps: [],
  });
  return useCallback(
    () => (enabled ? (client.getQueryData<ComposerHistoryEntry[]>(queryKey) ?? []) : []),
    [client, enabled, queryKey],
  );
}
