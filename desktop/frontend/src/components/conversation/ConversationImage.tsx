import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { AgentConversationImage } from "../../../bridge/commands";
import { Kept } from "../../conversation/kept";
import { Modal } from "../ui/Modal";
import { useConversationScope } from "./conversationScope";

// Data URLs are large, so only a few are kept.
const seen = new Kept<string>(12);

// A picture pasted with a prompt, read from the transcript, whole and in its
// own shape; a click shows it full size.
export function ConversationImage({ item, index }: { item: string; index: number }) {
  const { projectName, session } = useConversationScope();
  const key = `${session.sessionId}\u0000${item}\u0000${index}`;
  const [url, setUrl] = useState<string | null>(() => seen.get(key) ?? null);
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(false);

  useEffect(() => {
    if (seen.get(key)) return;
    let alive = true;
    AgentConversationImage(projectName, session.provider, session.sessionId, item, index)
      .then((picture) => {
        const read = `data:${picture.mime};base64,${picture.data}`;
        seen.set(key, read);
        if (alive) setUrl(read);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [key, projectName, session.provider, session.sessionId, item, index]);

  if (failed || !url) {
    return (
      <span
        title={failed ? "Couldn't read the image." : undefined}
        className="flex h-[84px] w-[120px] items-center justify-center rounded-[10px] bg-[var(--bg-active)] text-[var(--text-muted)]"
      >
        {failed && <ImageOff size={18} />}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-label={`Image ${index + 1}`}
        onClick={() => setWhole(true)}
        className="flex min-h-[48px] min-w-[48px] max-w-full shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[var(--bg-active)]"
      >
        <img src={url} alt="" className="block h-auto max-h-[220px] w-auto max-w-[min(100%,320px)] object-contain" />
      </button>
      {whole && (
        <Modal
          open
          onClose={() => setWhole(false)}
          zIndexClassName="z-[9999]"
          backdropClassName="bg-black/80"
          containerClassName="p-6"
          contentClassName="flex max-h-full max-w-full items-center justify-center"
        >
          <img src={url} alt="" className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl" />
        </Modal>
      )}
    </>
  );
}
