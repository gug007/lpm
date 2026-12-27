import { type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { PinnedTabMark } from "./PinnedTabMark";
import { TabStateMark } from "./TabStateMark";
import { XIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";
import { TabTooltipCard, tabCardHasDetails } from "./TabTooltipCard";
import { ForkedName } from "../ForkedName";
import { AgentShellChip } from "../AgentShellChip";
import { PAUSED_TONE } from "../../agentPause";
import { useIsTruncated } from "../../hooks/useIsTruncated";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { withoutForkSuffix, type TabFork } from "../../paneTree";
import type { TerminalCommandState } from "../../store/terminalCommands";
import { actionAccentColor, actionTextColor } from "../../actionColors";
import { chordLabel } from "../../keys";
import { ShimmerIcon } from "../ShimmerIcon";

export function HeaderTab({
  label,
  icon,
  origin,
  fork,
  forkNumber,
  command,
  active,
  quiet = false,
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
  wideLabel = false,
}: {
  label: string;
  icon?: ReactNode;
  // The name the tab launched under, when the label on screen is no longer it
  // (an agent renamed the tab after its conversation). Shown in the tooltip so
  // the action behind a renamed tab stays findable.
  origin?: string;
  fork?: TabFork;
  // Which fork of its conversation the tab is, marked in front of its name.
  forkNumber?: number;
  command?: TerminalCommandState;
  active: boolean;
  // In a pane that isn't the one in focus: its open tab shows by a brighter name
  // alone, so only the pane being typed into has a filled tab.
  quiet?: boolean;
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
  // More room for a name nothing else on the tab stands in for (a service's).
  wideLabel?: boolean;
}) {
  const closable = !!onClose && !pinned;
  const name = forkNumber ? withoutForkSuffix(label) : label;
  const { ref: labelRef, truncated } = useIsTruncated(name);

  // A turn stopped beside a background shell is still running underneath, but
  // nothing in it moves: the label holds still and names what it waits on.
  const pause = shimmer && !waiting && !error ? agentStatus?.pause : undefined;
  const statusClassName = waiting
    ? "sidebar-waiting"
    : error
    ? "text-[var(--accent-red-text)]"
    : pause
    ? PAUSED_TONE
    : shimmer
    ? "sidebar-shimmer"
    : "";
  const hasStatus = shimmer || waiting || error;
  const running = !!shimmer && !waiting && !error && !pause;
  const mark = waiting ? "needs-you" : error ? "error" : done && !shimmer ? "done" : null;
  const statusStyle =
    done && !hasStatus
      ? { color: "var(--accent-blue-text)" }
      : !done && !hasStatus && color
        ? { color: active && quiet ? `color-mix(in srgb, ${actionTextColor(color)} 60%, var(--terminal-tab-active))` : actionTextColor(color) }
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

  // Only the name is held to a width. What trails it, a port or a state, has
  // room of its own, so it never pushes the name out.
  const nameNode = (
    <span
      ref={labelRef}
      className={`min-w-0 ${wideLabel ? "max-w-[150px]" : forkNumber ? "max-w-[90px]" : "max-w-[114px]"} truncate ${forkNumber ? "" : statusClassName}`}
      style={forkNumber ? undefined : statusStyle}
    >
      {name}
    </span>
  );
  const labelNode = forkNumber ? (
    <ForkedName n={forkNumber} className={statusClassName} style={statusStyle}>
      {nameNode}
    </ForkedName>
  ) : (
    nameNode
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
      className={`terminal-accents group relative flex h-6 shrink-0 select-none items-center gap-1.5 overflow-hidden rounded-md px-2 font-mono text-[11px] font-medium transition-colors duration-150 ${
        active && !quiet
          ? "bg-[var(--tab-accent-bg,var(--terminal-tab-active-bg))] text-[var(--terminal-tab-active)] shadow-[var(--tab-accent-ring,var(--terminal-tab-shadow))]"
          : `${active ? "text-[color-mix(in_srgb,var(--terminal-tab-active)_70%,var(--terminal-header-text))]" : "text-[var(--terminal-header-text)]"} hover:bg-[var(--tab-accent-hover,var(--terminal-header-hover))] hover:text-[var(--terminal-tab-active)]`
      }`}
    >
      {icon && (
        <span className="flex shrink-0 items-center">
          <span
            className={`flex items-center transition-opacity ${running ? "opacity-100" : active ? "opacity-90" : "opacity-60 group-hover:opacity-80"} [&>svg]:h-3.5 [&>svg]:w-3.5 ${closable ? "group-hover:hidden" : ""}`}
            style={statusStyle}
          >
            {running ? <ShimmerIcon className="[&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</ShimmerIcon> : icon}
          </span>
          {closable && (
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
          )}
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
      {mark && <TabStateMark state={mark} />}
      {pinned && <PinnedTabMark />}
      {pause && <AgentShellChip pause={pause} glyph={false} />}
      {trailing}
    </button>
  );
}
