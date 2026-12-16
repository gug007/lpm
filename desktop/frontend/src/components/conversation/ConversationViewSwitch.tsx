import { CHAT_VIEWS, CHAT_VIEW_LABEL, CHAT_VIEW_SHOWS, showChatView, useChatView } from "../../conversation/chatView";
import { FLOATING_SURFACE } from "./conversationScope";

// How much of the agent's work the chat shows. Picking one shows the chat.
export function ConversationViewSwitch() {
  const view = useChatView();
  return (
    <div
      role="group"
      aria-label="Chat view"
      className={`flex items-center gap-0.5 rounded-[9px] border p-[3px] shadow-lg ${FLOATING_SURFACE}`}
    >
      {CHAT_VIEWS.map((option) => {
        const on = option === view;
        const label = CHAT_VIEW_LABEL[option];
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            title={CHAT_VIEW_SHOWS[option]}
            onClick={() => showChatView(option)}
            className={`grid h-6 place-items-center rounded-md px-2 text-[12.5px] transition-colors ${
              on
                ? "bg-[var(--bg-active)] font-semibold text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <span className="col-start-1 row-start-1">{label}</span>
            {/* As wide as it is when picked, so the others don't move. */}
            <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
