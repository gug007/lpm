import { useState } from "react";
import { closedSessions } from "../../closedSessions";
import { useRecentSessions } from "../../hooks/useRecentSessions";
import { relativeAgo } from "../../relativeTime";
import { getProjectTerminals } from "../../terminals";
import { AgentGlyph } from "../terminal/AgentGlyph";
import type { RecentChats } from "./conversationScope";
import { START_CAPTION } from "./conversationStartStyle";

const SHOWN = 3;

// A new chat's way back to the project's last few conversations: a click opens
// one's tab, or resumes it in a new one. Read once, when the chat is shown empty.
export function ConversationRecentChats({
  projectName,
  self,
  recent,
}: {
  projectName: string;
  /** This chat's own conversation, left out. */
  self: string;
  recent: RecentChats;
}) {
  const [saved] = useState(() => ({
    history: closedSessions(projectName),
    hidden: new Set(getProjectTerminals(projectName).hiddenSessions ?? []),
  }));
  const rows = useRecentSessions(projectName, saved.history, saved.hidden, SHOWN + 1);
  const shown = (rows ?? []).filter((row) => row.storeBacked && row.sessionId !== self).slice(0, SHOWN);
  if (shown.length === 0) return null;
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className={START_CAPTION}>Continue a recent chat</h3>
      <div className="-mx-2.5 flex flex-col">
        {shown.map((row) => {
          const open = row.sessionId ? recent.tabOf(row.sessionId) : undefined;
          return (
            <button
              key={row.key}
              type="button"
              onClick={() => recent.resume(row)}
              className="group flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
            >
              <span className="mt-0.5 shrink-0">
                {row.provider && row.provider !== "cursor" ? <AgentGlyph agent={row.provider} /> : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span title={row.title} className="truncate text-[13px] text-[var(--text-primary)]">
                  {row.title}
                </span>
                {row.preview && row.preview !== row.title && (
                  <span className="truncate text-[12px] text-[var(--text-muted)]">{row.preview}</span>
                )}
              </span>
              <span className="mt-0.5 shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                {open ? "Open" : relativeAgo(Math.floor(row.updatedAt / 1000))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
