import { useEffect, useState } from "react";
import type { ComposerImage } from "../../composerValue";
import type { PromptItem } from "../../conversation/types";
import { useConversationScope } from "./conversationScope";
import { promptImages, sayLost } from "./promptImages";

/** A sent prompt's pictures as the composer's image chips, so editing it can
 *  keep or remove each one. Null while they're saved; one that can't be read is
 *  left out, and said. */
export function usePromptImages(item: PromptItem, wanted: boolean): ComposerImage[] | null {
  const scope = useConversationScope();
  const count = wanted ? (item.images ?? 0) : 0;
  const [images, setImages] = useState<ComposerImage[] | null>(count > 0 ? null : []);

  useEffect(() => {
    if (count === 0) return;
    let alive = true;
    void promptImages(scope, item.id, count).then(({ images, lost }) => {
      if (!alive) return;
      sayLost(lost);
      setImages(images);
    });
    return () => {
      alive = false;
    };
  }, [count, item.id, scope]);

  return images;
}
