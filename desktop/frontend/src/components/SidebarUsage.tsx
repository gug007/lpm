import { useMemo, useRef, useState } from "react";
import { formatTokenCount } from "../agentUsageFormat";
import { limitsKey, usageRows, type UsageAccount, type UsageRow } from "../sidebarUsage";
import { accountNote, codexAccountNote, type AccountMark, type AccountNote } from "../sidebarUsageNote";
import { useAgentLimits } from "../hooks/useAgentLimits";
import { projectCodexAccount } from "../codexProjectAccount";
import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useCodexAccountsOf } from "../hooks/useCodexAccountsOf";
import { useNow } from "../hooks/useNow";
import { useOnScreenClaudeTabAccount } from "../hooks/useOnScreenClaudeTabAccount";
import { useProjectClaudeAccounts } from "../hooks/useProjectClaudeAccounts";
import { useTokensToday } from "../hooks/useTokensToday";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { useMachineClaudeStore } from "../store/machineClaude";
import { useSettingsStore } from "../store/settings";
import { usageSidebarTools, usageSidebarWindow } from "./usageSidebarSettings";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { SidebarUsageAccountMenu } from "./SidebarUsageAccountMenu";
import { SidebarRowPopover } from "./SidebarRowPopover";
import { UsageBackIn } from "./UsageBackIn";
import { UsageLanes } from "./UsageLanes";
import { UsageProviderCard } from "./UsageProviderCard";
import { usagePercentColor } from "./usagePercentColor";
import { Tooltip } from "./ui/Tooltip";

const HOVER_DELAY_MS = 250;
const USAGE_POPOVER_WIDTH = 360;

function spentLine(row: UsageRow): string {
  if (row.tokens <= 0) return "";
  const sessions = row.sessions === 1 ? "1 session" : `${row.sessions} sessions`;
  return `${formatTokenCount(row.tokens)} spent today · ${sessions}`;
}

const TAG_FILLED =
  "font-medium bg-[color-mix(in_srgb,var(--accent-claude)_16%,transparent)] text-[var(--accent-claude-text)]";

const TAG: Record<AccountMark, { text: string; className: string }> = {
  tab: { text: "this tab", className: TAG_FILLED },
  current: { text: "in use", className: TAG_FILLED },
  next: {
    text: "new tabs",
    className:
      "text-[var(--accent-claude-text)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--accent-claude)_45%,transparent)]",
  },
  standby: {
    text: "pool",
    className:
      "text-[var(--text-muted)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--text-primary)_20%,transparent)]",
  },
};

function usageAccounts(
  accounts: { id: string; label: string }[] = [],
  statuses: Record<string, { email: string }> = {},
): UsageAccount[] {
  return accounts.map((a) => ({ id: a.id, label: a.label, email: statuses[a.id]?.email }));
}

function RowBody({ row, note }: { row: UsageRow; note?: AccountNote }) {
  const width = row.fraction > 0 ? Math.max(2, Math.round(row.fraction * 100)) : 0;
  return (
    <>
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: row.color, opacity: row.stale ? 0.5 : 1 }}
        />
        <span className="min-w-[42px] max-w-[96px] shrink-0 truncate text-[11px] text-[var(--text-secondary)]">
          {row.label}
        </span>
        {note && (
          <>
            <span
              aria-hidden="true"
              className={`shrink-0 rounded px-1 text-[10px] leading-4 ${TAG[note.mark].className}`}
            >
              {TAG[note.mark].text}
            </span>
            <span className="sr-only">{note.text}</span>
          </>
        )}
        {row.reached && row.detail ? (
          <UsageBackIn window={row.windowShort} time={row.detail} />
        ) : (
          <>
            {row.windowShort && (
              <span className="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{row.windowShort}</span>
            )}
            <span
              className={`${row.windowShort ? "" : "ml-auto "}min-w-0 truncate text-[10px] tabular-nums text-[var(--text-muted)]`}
            >
              {row.detail}
            </span>
          </>
        )}
        {row.percentText && (
          <span className={`w-8 shrink-0 text-right text-[11px] tabular-nums ${usagePercentColor(row)}`}>
            {row.percentText}
          </span>
        )}
        {row.laneText && <span className="sr-only">{row.laneText}</span>}
      </span>
      {row.lane || row.percent !== null ? (
        <UsageLanes upper={row} pace={row.pace} lower={row.lane} dim={row.stale} />
      ) : (
        <span className="block h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-active)]">
          <span
            className="block h-full rounded-full transition-[width] duration-500"
            style={{ width: `${width}%`, backgroundColor: row.fill, opacity: row.stale ? 0.4 : 1 }}
          />
        </span>
      )}
    </>
  );
}

// Live plan usage in the sidebar footer: one line per agent CLI — or per account
// of it, since each carries its own plan — with when its window comes back,
// over a two-lane bar of how much of that window and the other one is gone (the
// thin lower lane). A window that is used up takes the line until it resets,
// whichever one was chosen. A tool that has no window yet falls back
// to what it spent today, so a row never goes blank. Hovering a row opens the
// same card the Usage window shows. The lines are of the machine the selected
// project is on: this Mac, or the paired machine. With more than one Claude
// account listed, the selected project's account carries an "in use" tag and
// the rest of its pool a "pool" tag. A Claude tab on screen that runs on
// another account tags that one "this tab", and the project's then reads
// "new tabs". Right-clicking an account row switches to that account. Codex's
// accounts carry only the "in use" tag, as a project has one of them at a time.
export function SidebarUsage({ onOpen, collapsed = false }: { onOpen: () => void; collapsed?: boolean }) {
  const enabled = useSettingsStore((s) => s.usageInSidebar ?? true);
  const seen = enabled && !collapsed;
  const tools = useSettingsStore(usageSidebarTools);
  const choice = useSettingsStore(usageSidebarWindow);
  const selected = useAppStore((s) => s.selected);
  const projects = useAppStore((s) => s.projects);
  const host = peerSlugOf(selected);
  const { limits } = useAgentLimits(enabled ? host : null);
  const { stats } = useTokensToday(seen, host);
  const now = useNow(seen, 30_000);
  const machine = useClaudeAccountsOf(enabled ? selected : null);
  const machineName = useMachineClaudeStore((s) => (host ? s.aliases[host] : undefined));
  const inUse = useProjectClaudeAccounts(enabled ? selected : null, machine);
  const onScreenAccount = useOnScreenClaudeTabAccount(enabled ? selected : null);
  const [hovered, setHovered] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [menu, setMenu] = useState<{ account: string; label: string; x: number; y: number } | null>(null);
  const timer = useRef<number | null>(null);

  const codexMachine = useCodexAccountsOf(enabled ? selected : null);
  const claudeAccounts = machine?.accounts;
  const claudeStatuses = machine?.statuses;
  const codexAccounts = codexMachine?.accounts;
  const codexStatuses = codexMachine?.statuses;
  const accounts = useMemo(
    () => ({
      claude: usageAccounts(claudeAccounts, claudeStatuses),
      codex: usageAccounts(codexAccounts, codexStatuses),
    }),
    [claudeAccounts, claudeStatuses, codexAccounts, codexStatuses],
  );

  const rows = useMemo(
    () => (enabled ? usageRows(limits, stats, now, { tools, window: choice, accounts }) : []),
    [enabled, limits, stats, now, tools, choice, accounts],
  );

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const open = (id: string, target: HTMLElement) => {
    clearTimer();
    const anchor = target.getBoundingClientRect();
    timer.current = window.setTimeout(() => setHovered({ id, anchor }), HOVER_DELAY_MS);
  };

  const close = () => {
    clearTimer();
    setHovered(null);
  };

  if (rows.length === 0) return null;

  const selectedProject = projects.find((p) => p.name === selected);
  const codexInUse = selectedProject ? projectCodexAccount(selectedProject, projects, codexAccounts ?? []) : null;
  // An account with no row has nowhere to carry "this tab", and "new tabs"
  // without it would read as if nothing were in use.
  const tabAccount =
    onScreenAccount && rows.some((row) => row.id === limitsKey("claude", onScreenAccount)) ? onScreenAccount : null;
  const noteFor = (row: UsageRow): AccountNote | undefined => {
    if (!selected || !row.account || !row.split) return undefined;
    const name = displayNameForProjectName(selected, projects);
    const project = machineName ? `${name} on ${machineName}` : name;
    return row.provider === "codex"
      ? codexAccountNote(row.account, codexInUse, project)
      : accountNote(row.account, inUse, tabAccount, project);
  };

  return (
    <div className="flex flex-col gap-0.5 px-2 pb-0.5 pt-1">
      {rows.map((row) => {
        const { account } = row;
        const note = noteFor(row);
        const button = (
          <button
            type="button"
            onClick={onOpen}
            onMouseEnter={(e) => row.data && open(row.id, e.currentTarget)}
            onMouseLeave={close}
            onContextMenu={
              row.provider === "claude" && account
                ? (e) => {
                    e.preventDefault();
                    close();
                    setMenu({ account, label: row.label, x: e.clientX, y: e.clientY });
                  }
                : undefined
            }
            className="flex w-full flex-col gap-1 rounded-md px-3 py-1 text-left hover:bg-[var(--bg-hover)]"
          >
            <RowBody row={row} note={note} />
          </button>
        );
        const spent = spentLine(row);
        // Another machine's logins are not this Mac's, so its card says whose they are.
        const subtitle = [row.subtitle, machineName && `on ${machineName}`].filter(Boolean).join(" · ") || undefined;

        // Only a row backed by a usage snapshot has a card to show; one that
        // knows nothing but the day's spend keeps the plain tooltip.
        if (!row.data) {
          return (
            <Tooltip
              key={row.id}
              side="right"
              delay={HOVER_DELAY_MS}
              wide
              triggerClassName="flex w-full"
              content={
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{row.label}</span>
                  {subtitle && <span className="opacity-70">{subtitle}</span>}
                  {note && <span>{note.text}</span>}
                  {spent && <span className="tabular-nums">{spent}</span>}
                  <span className="opacity-70">No usage window reported yet.</span>
                </span>
              }
            >
              {button}
            </Tooltip>
          );
        }

        return (
          <div key={row.id} className="contents">
            {button}
            {hovered?.id === row.id && (
              <SidebarRowPopover anchor={hovered.anchor} width={USAGE_POPOVER_WIDTH}>
                <UsageProviderCard
                  data={row.data}
                  now={now}
                  title={row.label}
                  subtitle={subtitle}
                  stacked
                  fiveHourFirst={row.windowShort === "5h"}
                  footer={
                    note || spent ? (
                      <span className="flex flex-col gap-1">
                        {note && <span>{note.text}</span>}
                        {spent && <span>{spent}</span>}
                      </span>
                    ) : undefined
                  }
                />
              </SidebarRowPopover>
            )}
          </div>
        );
      })}
      {menu && (
        <SidebarUsageAccountMenu
          account={menu.account}
          label={menu.label}
          host={host}
          limits={limits}
          inUse={inUse}
          x={menu.x}
          y={menu.y}
          onOpenUsage={onOpen}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
