import { hasPrimaryMod } from "./keyEvents";
import { enterHint } from "./shortcutHints";

export const COMMIT_HINT = enterHint({ meta: true });
export const COMMIT_PUSH_HINT = enterHint({ meta: true, shift: true });

type EnterPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "preventDefault">;

/** Runs `commit` for the keys that commit from a message, with a push when Shift is held. */
export function onCommitKey(e: EnterPress, commit: (andPush: boolean) => void): void {
  if (e.key !== "Enter" || !hasPrimaryMod(e)) return;
  e.preventDefault();
  commit(e.shiftKey);
}
