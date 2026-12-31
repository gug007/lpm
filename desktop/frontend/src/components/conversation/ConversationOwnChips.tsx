import type { OwnWords } from "../../conversation/ownWords";
import { useConversationScope } from "./conversationScope";

// The pictures and files that went with a prompt written in the person's own
// words; a click opens one.
export function ConversationOwnChips({ attached }: { attached: OwnWords["attached"] }) {
  const { openFile } = useConversationScope();
  return (
    <div className="-mx-1 mb-1.5 mt-0.5 flex flex-wrap justify-end gap-1.5">
      {attached.map(({ id, icon: Icon, label, path }) => (
        <button
          key={id}
          type="button"
          onClick={() => openFile(path)}
          className="flex h-6 max-w-[280px] items-center gap-1.5 rounded-md bg-[var(--bg-active)] px-2 text-[11.5px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <Icon size={12} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </button>
      ))}
    </div>
  );
}
