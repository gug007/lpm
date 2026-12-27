import { ImageOff } from "lucide-react";
import type { PromptPicture } from "./usePromptPictures";

// A picture pasted with a prompt, whole and in its own shape; a click shows it
// full size.
export function ConversationImage({
  picture: { url, failed },
  name,
  onOpen,
}: {
  picture: PromptPicture;
  name: string;
  onOpen: () => void;
}) {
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
    <button
      type="button"
      aria-label={name}
      onClick={onOpen}
      className="flex min-h-[48px] min-w-[48px] max-w-full shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[var(--bg-active)]"
    >
      <img src={url} alt="" className="block h-auto max-h-[220px] w-auto max-w-[min(100%,320px)] object-contain" />
    </button>
  );
}
