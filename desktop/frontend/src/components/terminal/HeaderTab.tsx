import { type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Pin } from "lucide-react";
import { XIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";
import { TabTooltipCard, tabCardHasDetails } from "./TabTooltipCard";
import { AgentShellChip } from "../AgentShellChip";
import { PAUSED_TONE } from "../../agentPause";
import { useIsTruncated } from "../../hooks/useIsTruncated";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import type { TabFork } from "../../paneTree";
import type { TerminalCommandState } from "../../store/terminalCommands";
import { actionAccentColor, actionTextColor } from "../../actionColors";
import { chordLabel } from "../../keys";
import { ShimmerIcon } from "../ShimmerIcon";

export function HeaderTab({
  label,
  icon,
  origin,
  fork,
  command,
  active,
  onClick,
  onClose,
  onContextMenu,
  pinned,
  shimmer,
  done,
  waiting,
  error,
  agentStatus,
  color,
  trailing,
  stripKey,
  account,
  popup,
}: {
  label: string;
  icon?: ReactNode;
  // The name the tab launched under, when the label on screen is no longer it
  // (an agent renamed the tab after its conversation). Shown in the tooltip so
  // the action behind a renamed tab stays findable.
  origin?: string;
  fork?: TabFork;
  command?: TerminalCommandState;
  active: boolean;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  onClose?: () => void;
  onContextMenu?: (e: MouseEvent<HTMLButtonElement>) => void;
  pinned?: boolean;
  shimmer?: boolean;
  done?: boolean;
  waiting?: boolean;
  error?: boolean;
  // What the tab's agent is doing and for how long. The strip has no room for a
  // running timer, so it lives in the tooltip — which is also the only way to
  // read it for a tab that isn't in front.
  agentStatus?: PaneAgentStatus | null;
  // Accent tint for the label (from the action that launched the tab). Status
  // colors (error/waiting/shimmer/done) take precedence while active.
  color?: string;
  trailing?: ReactNode;
  // Names the tab to its strip's overflow count (useHiddenTabs).
  stripKey?: string;
  // The card row naming the Claude account a Claude tab runs as.
  account?: ReactNode;
  // The popup of the action that launched the tab, under the card's rows.
  popup?: { node: ReactNode; width: number };
}) {
  const closable = !!onClose && !pinned;
  const hasHoverIcon = closable || !!pinned;
  const { ref: labelRef, truncated } = useIsTruncated(label);

  // A turn stopped beside a background shell is still running underneath, but
  // nothing in it moves: the label holds still and names what it waits on, in
  // room of its own so the name keeps the width it had.
  const pause = shimmer && !waiting && !error ? agentStatus?.pause : undefined;
  const statusClassName = waiting
    ? "sidebar-waiting"
    : error
    ? "text-red-400"
    : pause
    ? PAUSED_TONE
    : shimmer
    ? "sidebar-shimmer"
    : "";
  const hasStatus = shimmer || waiting || error;
  const running = !!shimmer && !waiting && !error && !pause;
  const statusStyle =
    done && !hasStatus
      ? { color: "var(--accent-blue)" }
      : !done && !hasStatus && color
        ? { color: actionTextColor(color) }
        : undefined;

  // Tint the active pill (and inactive hover) with the launching action's
  // accent. A running tab swaps in the violet "working" accent instead;
  // error/waiting/done keep the neutral pill so their label color stands
  // alone. Neutral fallbacks in the classes cover uncolored tabs.
  const accent = running
    ? "var(--accent-violet)"
    : !done && !hasStatus && color
      ? actionAccentColor(color)
      : undefined;
  const accentStyle =
    accent !== undefined
      ? ({
          "--tab-accent-bg": `color-mix(in srgb, ${accent} 12%, var(--terminal-tab-active-bg))`,
          "--tab-accent-ring": `inset 0 0 0 1px color-mix(in srgb, ${accent} 30%, transparent), 0 1px 2px rgba(0,0,0,0.10)`,
          "--tab-accent-hover": `color-mix(in srgb, ${accent} 10%, transparent)`,
        } as CSSProperties)
      : undefined;

  const labelNode = (
    <span ref={labelRef} className={`min-w-0 truncate ${statusClassName}`} style={statusStyle}>
      {label}
    </span>
  );

  // A tab with an agent in it, or one renamed away from the action that
  // launched it, gets a card lined up under the tab. Everything else keeps the
  // plain one-line tooltip, shown only when the strip clips the label.
  const card = tabCardHasDetails(agentStatus, origin, fork, command, !!account, !!popup);
  const tooltip = card ? (
    <TabTooltipCard
      label={label}
      icon={icon}
      origin={origin}
      color={color}
      agentStatus={agentStatus}
      fork={fork}
      command={command}
      account={account}
      popup={popup?.node}
    />
  ) : (
    label
  );

  return (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      onAuxClick={(e) => {
        if (e.button === 1 && closable) {
          e.preventDefault();
          onClose!();
        }
      }}
      data-active-tab={active || undefined}
      data-strip-tab={stripKey}
      style={accentStyle}
      className={`group relative flex h-6 ${pause ? "max-w-[212px]" : "max-w-[150px]"} shrink-0 select-none items-center gap-1.5 overflow-hidden rounded-md px-2 font-mono text-[11px] font-medium transition-colors duration-150 ${
        active
          ? "bg-[var(--tab-accent-bg,var(--terminal-tab-active-bg))] text-[var(--terminal-tab-active)] shadow-[var(--tab-accent-ring,var(--terminal-tab-shadow))]"
          : "text-[var(--terminal-header-text)] hover:bg-[var(--tab-accent-hover,var(--terminal-header-hover))] hover:text-[var(--terminal-tab-active)]"
      }`}
    >
      {icon && (
        <span className="flex shrink-0 items-center">
          <span
            className={`flex items-center transition-opacity ${running ? "opacity-100" : active ? "opacity-90" : "opacity-60 group-hover:opacity-80"} [&>svg]:h-3.5 [&>svg]:w-3.5 ${hasHoverIcon ? "group-hover:hidden" : ""}`}
            style={statusStyle}
          >
            {running ? <ShimmerIcon className="[&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</ShimmerIcon> : icon}
          </span>
          {pinned ? (
            <Tooltip content="Pinned (right-click to unpin)" side="bottom" triggerClassName="hidden group-hover:inline-flex">
              <span className="flex items-center opacity-80 [&>svg]:h-3.5 [&>svg]:w-3.5">
                <Pin size={14} />
              </span>
            </Tooltip>
          ) : closable ? (
            <Tooltip content={`Close  ·  ${chordLabel({ key: "w", meta: true })}`} side="bottom" triggerClassName="hidden group-hover:inline-flex">
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onClose!();
                }}
                className="flex items-center rounded opacity-70 transition-colors hover:text-[var(--accent-red)] hover:opacity-100 [&>svg]:h-3.5 [&>svg]:w-3.5"
              >
                <XIcon />
              </span>
            </Tooltip>
          ) : null}
        </span>
      )}
      {truncated || card ? (
        <Tooltip
          content={tooltip}
          side="bottom"
          align={card ? "start" : "center"}
          wide={card}
          maxWidth={popup ? popup.width + 32 : undefined}
          maxLines={3}
          triggerClassName="flex min-w-0"
        >
          {labelNode}
        </Tooltip>
      ) : (
        labelNode
      )}
      {pause && <AgentShellChip pause={pause} glyph={false} />}
      {trailing}
    </button>
  );
}
