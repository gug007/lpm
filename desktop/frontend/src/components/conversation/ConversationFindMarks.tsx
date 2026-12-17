import type { RefObject } from "react";
import type { ConversationFind } from "./useConversationFind";
import { useFindMarks } from "./useFindMarks";

const line = (y: number) => `M0 ${y + 1}h8`;

// A mark for each match over the conversation's scrollbar, the one shown
// stronger, so the reader sees where in the chat the words are.
export function ConversationFindMarks({
  find,
  scroller,
}: {
  find: ConversationFind;
  scroller: RefObject<HTMLElement | null>;
}) {
  const marks = useFindMarks(scroller, find);
  if (!marks) return null;
  return (
    <svg aria-hidden="true" data-find-marks className="pointer-events-none absolute inset-y-0 right-0 z-10 h-full w-2" strokeWidth={2}>
      <path d={marks.all.map(line).join("")} stroke="color-mix(in srgb, var(--accent-amber) 55%, transparent)" />
      {marks.current !== null && <path d={line(marks.current)} stroke="var(--accent-amber)" strokeWidth={4} />}
    </svg>
  );
}
