import { Fragment, useMemo, type Ref } from "react";
import { ImageIcon } from "lucide-react";
import { promptParts } from "../sendLater/preview";
import { PromptChipPill } from "./PromptChipPill";

// What a row cut to one line draws of a prompt: more would never show.
const LINE_MAX = 400;

interface QueuedPromptTextProps {
  text: string;
  // All of it, its line breaks as written, rather than one line.
  unfolded: boolean;
  textRef: Ref<HTMLSpanElement>;
  // Folds or unfolds it; absent when there is nothing more to show.
  onToggle?: () => void;
}

// A queued prompt's words, with a chip where it carries something.
export function QueuedPromptText({ text, unfolded, textRef, onToggle }: QueuedPromptTextProps) {
  const parts = useMemo(() => promptParts(text.trim()), [text]);
  const onlyImages = parts.every((part) => part.kind === "image" || (part.kind === "text" && !part.text.trim()));
  let room = unfolded ? Infinity : LINE_MAX;

  // A click that ends a selection is reading, not folding.
  const toggle = () => {
    if (window.getSelection()?.isCollapsed !== false) onToggle?.();
  };

  return (
    <span
      ref={textRef}
      onClick={onToggle && toggle}
      className={`min-w-0 flex-1 text-[var(--composer-fg)] ${
        unfolded
          ? "max-h-[187px] select-text overflow-y-auto whitespace-pre-wrap break-words pb-1 pr-3.5 pt-[3px] leading-[18px] [overflow-wrap:anywhere]"
          : "truncate"
      } ${onToggle ? "cursor-pointer" : ""}`}
    >
      {!unfolded && onlyImages
        ? "Image"
        : parts.map((part, i) => {
            if (part.kind === "chip") return <PromptChipPill key={i} spec={part.spec} />;
            if (part.kind === "image") {
              return unfolded ? (
                <span key={i} className="mx-0.5 inline-flex items-center gap-1 align-middle text-[12px] text-[var(--composer-fg-muted)]">
                  <ImageIcon size={12} strokeWidth={1.75} aria-hidden="true" />
                  Image
                </span>
              ) : null;
            }
            if (room <= 0) return null;
            const words = unfolded ? part.text : part.text.replace(/\s+/g, " ").slice(0, room);
            room -= words.length;
            return <Fragment key={i}>{words}</Fragment>;
          })}
    </span>
  );
}
