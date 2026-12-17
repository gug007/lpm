import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { peerSlugOf } from "../../peer/markers";
import { loadImageDataUrl } from "../imageDataUrl";
import { useConversationScope } from "./conversationScope";

// A picture of a prompt the conversation doesn't hold yet, read from the file
// it was sent as, in the shape it has once the prompt lands (ConversationImage).
export function ConversationPendingPicture({ path }: { path: string }) {
  const { terminalId } = useConversationScope();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadImageDataUrl(path, terminalId ? peerSlugOf(terminalId) : null)
      .then((read) => alive && setUrl(read))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [path, terminalId]);

  if (!url) {
    return (
      <span className="flex h-[84px] w-[120px] items-center justify-center rounded-[10px] bg-[var(--bg-active)] text-[var(--text-muted)]">
        {failed && <ImageOff size={18} aria-hidden="true" />}
      </span>
    );
  }
  return (
    <span className="flex min-h-[48px] min-w-[48px] max-w-full shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[var(--bg-active)]">
      <img src={url} alt="" className="block h-auto max-h-[220px] w-auto max-w-[min(100%,320px)] object-contain" />
    </span>
  );
}
