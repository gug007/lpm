import { isMac } from "../../platform";
import { enterHint } from "../../shortcutHints";

// The list's keys (useTodoListKeys), as its hints and its menu show them.
export const TODO_KEYS = {
  open: "↵",
  run: enterHint({ meta: true }),
  done: "Space",
  delete: isMac ? "⌫" : "Del",
};
