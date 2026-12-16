import { create } from "zustand";
import type { TaskStarts } from "../boardUpNext";

interface BoardTasksStore {
  /** The new task's box is open on Up next. */
  composing: boolean;
  /** What it holds, kept while the board is away. A null project is the one
   *  the board was opened from. */
  draft: { text: string; project: string | null };
  /** The to-dos an agent is being started on from the board. */
  starts: TaskStarts;
}

/** New tasks on the board, for as long as the window is open. */
export const useBoardTasks = create<BoardTasksStore>(() => ({
  composing: false,
  draft: { text: "", project: null },
  starts: {},
}));
