import type { Ref } from "react";
import { Plus } from "lucide-react";
import { CARD_BUTTON_CLASS } from "./boardCardClass";

interface BoardNewTaskProps {
  open: boolean;
  onToggle: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** On Up next's heading: opens the box a new task is written in. */
export function BoardNewTask({ open, onToggle, ref }: BoardNewTaskProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label="New task"
      title="Write a task, to run now or keep for later"
      className={`-my-0.5 flex h-5 shrink-0 items-center gap-0.5 px-1.5 text-[11px] text-[var(--text-secondary)] ${CARD_BUTTON_CLASS}`}
    >
      <Plus size={11} aria-hidden="true" />
      Task
    </button>
  );
}
