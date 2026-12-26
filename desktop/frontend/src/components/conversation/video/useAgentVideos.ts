import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { videoPlacesKey, withAgentVideos, type AgentVideo } from "../../../conversation/agentVideos";
import type { ConversationRow } from "../../../conversation/rows";
import type { ConversationItem } from "../../../conversation/types";
import type { ConversationRowsPlace } from "../ConversationRows";

const NONE: AgentVideo[] = [];

export interface AgentVideoRows {
  /** The chat's rows with its agent's videos among them. */
  rows: ConversationRow[];
  byId: ReadonlyMap<string, AgentVideo>;
}

// The videos the chat's agent makes, each in its place among `chatRows`. Only a
// video that moves to another place makes new rows, not one that gets further.
export function useAgentVideos(
  chatRows: ConversationRow[],
  items: ConversationItem[],
  videos: AgentVideo[] = NONE,
): AgentVideoRows {
  const places = videoPlacesKey(videos);
  const rows = useMemo(
    () => withAgentVideos(chatRows, items, videos),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `places` is all of `videos` the rows go by
    [chatRows, items, places],
  );
  const byId = useMemo(() => new Map(videos.map((video) => [video.id, video])), [videos]);
  return { rows, byId };
}

// A video that got ready while the reader was further up, until they get to the
// end: what goes to it. Null while there's none to say.
export function useVideoReady(
  { rows, byId }: AgentVideoRows,
  atEnd: boolean,
  place: RefObject<ConversationRowsPlace | null>,
  toEnd: () => void,
): (() => void) | null {
  const making = useRef(new Set<string>());
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    for (const { id, stage } of byId.values()) {
      if (stage === "making") making.current.add(id);
      else if (making.current.delete(id) && stage === "ready") setReady(id);
    }
  }, [byId]);
  if (ready && (atEnd || byId.get(ready)?.stage !== "ready")) setReady(null);
  if (!ready || atEnd) return null;
  return () => {
    setReady(null);
    const row = rows.find((r) => r.kind === "videos" && r.ids.includes(ready));
    if (!row || !place.current?.toRow(row.id)) toEnd();
  };
}
