import { memo } from "react";
import { count } from "../../count";
import { capitalized } from "../../generate";
import { hasChat, type TrayAgent } from "../../conversation/agentsTray";
import { tokenCount } from "../../conversation/replyMeta";
import { ConversationAgentTime } from "./ConversationAgentTime";
import { ConversationMark, type MarkTone } from "./ConversationMark";
import { MONO, ROW_HOVER } from "./conversationScope";

const TRAY_STILL = "flex w-full min-w-0 items-center gap-2 px-3 text-left text-[13px] outline-none focus-visible:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
export const TRAY_LINE = `${TRAY_STILL} ${ROW_HOVER}`;
export const TRAY_CURRENT = "bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
// Kind, step and tokens show only where the list has room for them.
export const TRAY_WIDE = "hidden @[34rem]:block";

const TONES: Record<TrayAgent["state"], MarkTone> = { working: "running", back: "done", failed: "failed", stopped: "stopped" };

/** How an agent's state reads as a step's mark, for its time. */
export const trayTone = (state: TrayAgent["state"]): MarkTone => TONES[state];

/** What an agent's line says it's at: its newest step, or how it ended. */
export function trayStep({ item, state }: TrayAgent): string {
  if (state === "working") return item.agent?.now || "Starting";
  if (state === "failed") return item.note ? `Failed · ${item.note}` : "Failed";
  const steps = item.agent?.steps;
  const how = state === "stopped" ? "Stopped" : "Back";
  return steps !== undefined ? `${how} · ${count(steps, "step", "steps")}` : how;
}

// One agent Claude sent off, as the agents' card lists it: its mark, what it
// was asked, its kind when it differs from the rest's, the step it's on or how
// it ended, its time and tokens. The one whose own chat shows is lit; clicking
// it again goes back to main. A workflow's line has no chat to open.
export const ConversationTrayRow = memo(function ConversationTrayRow({
  agent,
  current,
  shared,
  tokens,
  onOpen,
}: {
  agent: TrayAgent;
  current: boolean;
  /** The kind most of the agents share, left out of their lines. */
  shared?: string;
  /** Some line has a token count, so each keeps the column. */
  tokens: boolean;
  onOpen: (id: string) => void;
}) {
  const { name, item, state } = agent;
  const kind = item.agent?.kind !== shared ? item.agent?.kind : undefined;
  const used = item.agent?.tokens;
  const step = trayStep(agent);
  const opens = hasChat(item);
  return (
    <button
      type="button"
      data-tray-line
      aria-current={current || undefined}
      aria-disabled={!opens || undefined}
      aria-label={`${name}: ${step}`}
      onClick={opens ? () => onOpen(agent.id) : undefined}
      className={`${opens ? TRAY_LINE : `${TRAY_STILL} cursor-default`} h-[22px] ${current ? TRAY_CURRENT : ""}`}
    >
      <ConversationMark tone={trayTone(state)} />
      <span className={`min-w-0 shrink truncate text-[var(--text-primary)] ${current ? "font-semibold" : ""}`}>{name}</span>
      {kind && <span className={`${TRAY_WIDE} shrink-0 text-[var(--text-muted)]`}>· {capitalized(kind)}</span>}
      <span
        className={`${TRAY_WIDE} min-w-0 flex-1 truncate ${state === "working" ? MONO : ""} ${
          state === "failed" ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"
        }`}
      >
        · {step}
      </span>
      {state !== "stopped" && <ConversationAgentTime item={item} tone={trayTone(state)} className="ml-auto text-xs" />}
      {tokens && (
        <span
          title={used !== undefined ? `${tokenCount(used)} tokens` : undefined}
          className={`${TRAY_WIDE} w-[38px] shrink-0 text-right text-xs tabular-nums text-[var(--text-muted)]`}
        >
          {used !== undefined && tokenCount(used)}
        </span>
      )}
    </button>
  );
});
