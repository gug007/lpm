import type { ReactNode } from "react";
import type { ActionInfo } from "../types";
import { withEmoji } from "../withEmoji";
import { EmojiLabel } from "./EmojiLabel";
import { SvgLabel } from "./SvgLabel";

// What a button shows: its `labelSvg` edge to edge, else its text with `padding`,
// and `after` it, inside the same padding.
export function ActionFace({ action, padding, after }: { action: ActionInfo; padding: string; after?: ReactNode }) {
  const text = (
    <span className={`flex items-center ${padding}`}>
      <EmojiLabel emoji={action.emoji} label={action.label} />
      {after}
    </span>
  );
  if (!action.labelSvg) return text;
  return <SvgLabel markup={action.labelSvg} alt={withEmoji(action.emoji, action.label)} fallback={text} />;
}
