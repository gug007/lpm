import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { ComposerHistoryEntry } from "../store/composerDrafts";
import { MESSAGE_HISTORY_KEY, recallHistory } from "../store/messageHistory";
import { ownFirst, type RecalledPrompt } from "../components/composerRecall";

// The project's sent prompts ↑ reaches past this terminal's own, the tab's own
// ones first: the ring this session sent from is gone after a restart, and
// these are what brings them back. Kept current in the query cache (every send
// refetches it) without re-rendering the composer, and read when ↑ is pressed.
// A guest at a shared tab gets none of them.
export function useProjectRecall(
  projectName: string,
  historyKey: string,
  enabled: boolean,
): () => ComposerHistoryEntry[] {
  const client = useQueryClient();
  const queryKey = useMemo(() => [MESSAGE_HISTORY_KEY, "recall", projectName], [projectName]);
  useQuery({
    queryKey,
    queryFn: async (): Promise<RecalledPrompt[]> =>
      (await recallHistory(projectName)).map(({ text, images, terminalId }) => ({ text, images, terminalId })),
    enabled,
    notifyOnChangeProps: [],
  });
  return useCallback(
    () => (enabled ? ownFirst(client.getQueryData<RecalledPrompt[]>(queryKey) ?? [], historyKey) : []),
    [client, enabled, queryKey, historyKey],
  );
}
