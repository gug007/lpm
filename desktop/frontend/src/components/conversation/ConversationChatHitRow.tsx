import type { ReactNode } from "react";
import { chatHitId } from "./chatHitId";

export function ConversationChatHitRow({
  listId,
  index,
  selected,
  onSelect,
  onOpen,
  children,
}: {
  listId: string;
  index: number;
  selected: boolean;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
  children: ReactNode;
}) {
  return (
    <div
      id={chatHitId(listId, index)}
      role="option"
      aria-selected={selected}
      onMouseMove={() => !selected && onSelect(index)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onOpen(index)}
      className={`cursor-pointer rounded-[5px] px-2 py-px ${selected ? "bg-[color-mix(in_srgb,var(--text-primary)_13%,transparent)]" : ""}`}
    >
      {children}
    </div>
  );
}
