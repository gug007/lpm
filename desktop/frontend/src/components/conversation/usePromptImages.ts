import { useEffect, useState } from "react";
import type { ComposerImage } from "../../composerValue";
import type { PromptItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { savePicture } from "../../savePicture";
import { useConversationScope, type ConversationScope } from "./conversationScope";
import { readPicture } from "./promptPictures";

// Each picture is saved once, so opening the same prompt again reuses its file.
const saved = new Map<string, string>();

async function pictureFile(scope: ConversationScope, item: string, index: number): Promise<string | null> {
  const key = `${scope.terminalId ?? ""}\u0000${scope.session.sessionId}\u0000${item}\u0000${index}`;
  const had = saved.get(key);
  if (had) return had;
  const url = await readPicture(scope.projectName, scope.session, item, index).catch(() => null);
  const parts = url && /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!parts) return null;
  const path = await savePicture(scope.terminalId, parts[2], parts[1]);
  if (path) saved.set(key, path);
  return path;
}

/** A sent prompt's pictures as the composer's image chips, saved where its
 *  terminal reads them, so editing it can keep or remove each one. Null while
 *  they're saved; one that can't be read is left out, and said. */
export function usePromptImages(item: PromptItem, wanted: boolean): ComposerImage[] | null {
  const scope = useConversationScope();
  const count = wanted ? (item.images ?? 0) : 0;
  const [images, setImages] = useState<ComposerImage[] | null>(count > 0 ? null : []);

  useEffect(() => {
    if (count === 0) return;
    let alive = true;
    const each = Array.from({ length: count }, (_, i) => pictureFile(scope, item.id, i));
    void Promise.all(each).then((paths) => {
      if (!alive) return;
      const kept = paths.filter((path): path is string => path !== null);
      const lost = count - kept.length;
      if (lost > 0) toast.error(lost === 1 ? "Couldn't add the image" : `Couldn't add ${lost} images`);
      setImages(kept.map((path, i) => ({ token: i + 1, path })));
    });
    return () => {
      alive = false;
    };
  }, [count, item.id, scope]);

  return images;
}
