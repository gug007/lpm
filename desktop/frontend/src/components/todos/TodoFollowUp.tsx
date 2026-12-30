import { useState, type KeyboardEvent } from "react";
import { CornerDownLeft } from "lucide-react";
import { isImeComposing } from "../../imeComposing";
import { askTodoAgain } from "../../todoChat";
import type { Todo } from "../../todos";
import { TODO_RUN } from "./todoStyles";

// Asks the agent that finished a to-do to change something, in the chat it ran
// in. The to-do itself stays as it was written.
export function TodoFollowUp({ todo }: { todo: Todo }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const words = text.trim();
  const send = async () => {
    if (!words || sending) return;
    setSending(true);
    if (await askTodoAgain(todo, words)) setText("");
    setSending(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.shiftKey || isImeComposing(e)) return;
    e.preventDefault();
    void send();
  };
  return (
    <div className="flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] pl-2.5 pr-1 transition-colors focus-within:border-[var(--text-muted)]">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="What should change?"
        aria-label="What should change?"
        className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      {words && (
        <button type="button" onClick={() => void send()} disabled={sending} className={TODO_RUN}>
          Send
          <CornerDownLeft size={12} aria-hidden />
        </button>
      )}
    </div>
  );
}
