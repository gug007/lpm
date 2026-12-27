import { useEffect, useState } from "react";
import { useConversationScope } from "./conversationScope";
import { readPicture, seenPicture } from "./promptPictures";

export interface PromptPicture {
  /** Null until it's been read. */
  url: string | null;
  failed: boolean;
}

/** The `count` pictures pasted with prompt `item`, read from the transcript. */
export function usePromptPictures(item: string, count: number): PromptPicture[] {
  const { projectName, session } = useConversationScope();
  const [pictures, setPictures] = useState<PromptPicture[]>(() =>
    Array.from({ length: count }, (_, i) => ({ url: seenPicture(session, item, i) ?? null, failed: false })),
  );

  useEffect(() => {
    let alive = true;
    const put = (at: number, picture: PromptPicture) =>
      alive && setPictures((was) => was.map((one, i) => (i === at ? picture : one)));
    for (let i = 0; i < count; i++) {
      if (seenPicture(session, item, i)) continue;
      readPicture(projectName, session, item, i)
        .then((url) => put(i, { url, failed: false }))
        .catch(() => put(i, { url: null, failed: true }));
    }
    return () => {
      alive = false;
    };
  }, [projectName, session, item, count]);

  return pictures;
}
