import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { BUBBLE, FAILED_RING, LINK_BUTTON, useFold } from "./conversationScope";
import { ConversationPromptBody } from "./ConversationPromptBody";
import { FOLD_LINES, usePromptFold } from "./usePromptFold";

const FADE = "linear-gradient(to bottom, #000 calc(100% - 2.4em), transparent)";
const FOLDED: CSSProperties = {
  maxHeight: `${FOLD_LINES * 1.45}em`,
  overflow: "hidden",
  maskImage: FADE,
  WebkitMaskImage: FADE,
};
const FAILED_FILL = "bg-[color-mix(in_srgb,var(--accent-red)_10%,transparent)]";

interface ConversationPromptBubbleProps {
  /** Keeps whether it's unfolded, by entry. */
  id: string;
  text: string;
  /** The entry, for a quote to find the reply it came from. */
  prompt?: string;
  /** The pictures sent with it, at the top. */
  images?: ReactNode;
  failed?: boolean;
  onContextMenu?: (e: MouseEvent) => void;
}

// A prompt's bubble: its pictures, then its words, which fade out past a
// screenful and say how much more there is.
export function ConversationPromptBubble({ id, text, prompt, images, failed, onContextMenu }: ConversationPromptBubbleProps) {
  const [open, toggle] = useFold(`prompt:${id}`);
  const { content, line, hidden } = usePromptFold();
  const folded = hidden > 0 && !open;
  return (
    <div
      onContextMenu={onContextMenu}
      className={`relative min-w-0 max-w-full select-text rounded-[18px] px-3.5 py-2 text-sm leading-[1.45] text-[var(--text-primary)] ${
        failed ? `${FAILED_FILL} ${FAILED_RING}` : BUBBLE
      }`}
    >
      {images}
      {text && (
        <div style={folded ? FOLDED : undefined}>
          <div ref={content} className="[&>:first-child]:mt-0 [&>:last-child]:mb-0">
            <ConversationPromptBody text={text} prompt={prompt} />
          </div>
        </div>
      )}
      <span ref={line} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 h-[1.45em] w-px" />
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className={`mt-1 flex items-center gap-0.5 ${LINK_BUTTON}`}
        >
          {open ? "Show less" : `Show ${hidden} more lines`}
          {open ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
