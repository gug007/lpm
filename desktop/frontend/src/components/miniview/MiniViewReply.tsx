import { useState } from "react";
import { deliverInput } from "../terminal/deliverInput";
import { isImeComposing } from "../../imeComposing";
import { interactiveSessions } from "../InteractivePane";

/** A one-line reply to an agent waiting on something its screen offers no choices for. */
export function MiniViewReply({ terminalId, agentName }: { terminalId: string; agentName: string }) {
  const [text, setText] = useState("");

  const send = () => {
    const session = interactiveSessions.get(terminalId);
    if (!text.trim() || !session) return;
    if (deliverInput(session, terminalId, text)) setText("");
  };
  return (
    <div className="border-t border-[var(--border)] px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isImeComposing(e)) {
            e.preventDefault();
            send();
          } else if (e.key === "Escape") {
            e.currentTarget.blur();
          }
        }}
        placeholder={`Reply to ${agentName}…`}
        aria-label={`Reply to ${agentName}`}
        spellCheck={false}
        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--text-muted)]"
      />
    </div>
  );
}
