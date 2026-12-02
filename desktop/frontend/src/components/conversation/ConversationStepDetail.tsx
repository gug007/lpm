import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { AgentConversationDetail } from "../../../bridge/commands";
import { Kept } from "../../conversation/kept";
import type { ConversationPart as Part, ToolItem } from "../../conversation/types";
import { ConversationPart } from "./ConversationPart";
import { PILL_BUTTON, useConversationScope } from "./conversationScope";

// What a step was given and returned, read once per state it reaches: a call
// still running is read again when it ends.
const read = new Kept<Part[]>(200);

export function ConversationStepDetail({ item }: { item: ToolItem }) {
  const { projectName, session, openFile } = useConversationScope();
  const key = `${session.sessionId}\u0000${item.id}\u0000${item.state}`;
  const [parts, setParts] = useState<Part[] | null>(() => read.get(key) ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const known = read.get(key);
    if (known) {
      setParts(known);
      return;
    }
    let alive = true;
    setParts(null);
    setError(null);
    AgentConversationDetail(projectName, session.provider, session.sessionId, item.id)
      .then((detail) => {
        if (!alive) return;
        const found = detail.ok ? detail.parts : [];
        read.set(key, found);
        setParts(found);
      })
      .catch((err) => alive && setError(String(err)));
    return () => {
      alive = false;
    };
  }, [key, projectName, session.provider, session.sessionId, item.id]);

  return (
    <div className="flex min-w-0 flex-col gap-2 px-3 pb-3 pt-0.5">
      {error ? (
        <p className="text-xs text-[var(--accent-red-text)]">{error}</p>
      ) : parts === null ? (
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Loader2 size={12} className="animate-spin" />
          Loading…
        </p>
      ) : parts.length === 0 && !item.path ? (
        <p className="text-xs text-[var(--text-muted)]">Nothing more to show.</p>
      ) : (
        parts.map((part, i) => <ConversationPart key={i} part={part} />)
      )}
      {item.path && (
        <div>
          <button
            type="button"
            onClick={() => openFile(item.path!)}
            className={PILL_BUTTON}
          >
            <FileText size={13} />
            Open file
          </button>
        </div>
      )}
    </div>
  );
}
