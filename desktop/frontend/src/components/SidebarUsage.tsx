import { useMemo, useRef, useState } from "react";
import { formatTokenCount } from "../agentUsageFormat";
import { MAIN_LOGIN } from "../claudePoolText";
import { limitsKey, usageRows, type UsageAccount, type UsageRow } from "../sidebarUsage";
import { accountNote, codexAccountNote, type AccountNote } from "../sidebarUsageNote";
import { useAgentLimits } from "../hooks/useAgentLimits";
import { projectCodexAccount } from "../codexProjectAccount";
import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useCodexAccountsOf } from "../hooks/useCodexAccountsOf";
import { useNow } from "../hooks/useNow";
import { useOnScreenClaudeTabAccount } from "../hooks/useOnScreenClaudeTabAccount";
import { useProjectClaudeAccounts } from "../hooks/useProjectClaudeAccounts";
import { useTokensToday } from "../hooks/useTokensToday";
import { peerSlugOf } from "../peer/markers";
import { claudeNeedsSignIn, codexNeedsSignIn, signInToAccount } from "../store/accountSignIn";
import { useAppStore } from "../store/app";
import { useMachineClaudeStore } from "../store/machineClaude";
import { useSettingsStore } from "../store/settings";
import { usageSidebarTools, usageSidebarWindow } from "./usageSidebarSettings";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { SidebarUsageClaudeMenu } from "./SidebarUsageClaudeMenu";
import { SidebarUsageCodexMenu } from "./SidebarUsageCodexMenu";
import { SidebarUsageNoReading } from "./SidebarUsageNoReading";
import { SIGN_IN, SIGN_IN_TEXT, SidebarUsageRow } from "./SidebarUsageRow";
import { SidebarRowPopover } from "./SidebarRowPopover";
import { UsageProviderCard } from "./UsageProviderCard";
import { Tooltip } from "./ui/Tooltip";

const HOVER_DELAY_MS = 250;
const USAGE_POPOVER_WIDTH = 360;

function spentLine(row: UsageRow): string {
  if (row.tokens <= 0) return "";
  const sessions = row.sessions === 1 ? "1 session" : `${row.sessions} sessions`;
  return `${formatTokenCount(row.tokens)} spent today · ${sessions}`;
}

function usageAccounts(
  accounts: { id: string; label: string }[] = [],
  statuses: Record<string, { email: string; signedIn: boolean }> = {},
  mainLabel = "",
): UsageAccount[] {
  const signedOut = (id: string) => statuses[id]?.signedIn === false;
  return [
    { id: MAIN_LOGIN, label: mainLabel, signedOut: signedOut(MAIN_LOGIN) },
    ...accounts.map((a) => ({ id: a.id, label: a.label, email: statuses[a.id]?.email, signedOut: signedOut(a.id) })),
  ];
}

// Live plan usage in the sidebar footer: one line per agent CLI — or per account
// of it, since each carries its own plan — with when its window comes back,
// over a two-lane bar of how much of that window and the other one is gone (the
// thin lower lane). A window that is used up takes the line until it resets,
// whichever one was chosen, and one about to run out until its pace drops. A
// tool that has no window yet falls back
// to what it spent today, so a row never goes blank. Hovering a row opens the
// same card the Usage window shows. The lines are of the machine the selected
// project is on: this Mac, or the paired machine. With more than one Claude
// account listed, the selected project's account carries an "in use" tag and
// the rest of its pool a "pool" tag. A Claude tab on screen that runs on
// another account tags that one "this tab", and the project's then reads
// "new tabs". Right-clicking an account row switches to that account. Codex's
// accounts carry only the "in use" tag, as a project has one of them at a time.
// An account that is signed out says so in place of its numbers, and signs in
// from there.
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
  const [menu, setMenu] = useState<{ tool: string; account: string; label: string; x: number; y: number } | null>(null);
  const timer = useRef<number | null>(null);

  const codexMachine = useCodexAccountsOf(enabled ? selected : null);
  const claudeAccounts = machine?.accounts;
  const claudeStatuses = machine?.statuses;
  const codexAccounts = codexMachine?.accounts;
  const codexStatuses = codexMachine?.statuses;
  const claudeMain = machine?.pool?.mainLabel;
  const codexMain = codexMachine?.mainLabel;
  const accounts = useMemo(
    () => ({
      claude: usageAccounts(claudeAccounts, claudeStatuses, claudeMain),
      codex: usageAccounts(codexAccounts, codexStatuses, codexMain),
    }),
    [claudeAccounts, claudeStatuses, claudeMain, codexAccounts, codexStatuses, codexMain],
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
  const planOf = (id?: string) => machine?.pool?.accounts.find((a) => a.id === id)?.planLabel;
  const noteFor = (row: UsageRow): AccountNote | undefined => {
    if (!selected || !row.account || !row.split) return undefined;
    const name = displayNameForProjectName(selected, projects);
    const project = machineName ? `${name} on ${machineName}` : name;
    return row.provider === "codex"
      ? codexAccountNote(row.account, codexInUse, project)
      : accountNote(row.account, inUse, tabAccount, project);
  };

  const menuProps = ({ tool: _, ...at }: NonNullable<typeof menu>) => ({
    ...at,
    host,
    limits,
    onOpenUsage: onOpen,
    onClose: () => setMenu(null),
  });

  return (
    <div className="flex flex-col gap-0.5 px-2 pb-0.5 pt-1">
      {rows.map((row) => {
        const { account } = row;
        const note = noteFor(row);
        const codex = row.provider === "codex";
        const hasMenu = codex ? !!codexAccounts?.length : row.provider === "claude";
        const signsIn =
          row.signedOut &&
          !!account &&
          (codex ? codexNeedsSignIn(codexMachine, account) : claudeNeedsSignIn(host, machine, account));
        const button = (
          <button
            type="button"
            onClick={onOpen}
            onMouseEnter={(e) => row.data && open(row.id, e.currentTarget)}
            onMouseLeave={close}
            onContextMenu={
              hasMenu && account
                ? (e) => {
                    e.preventDefault();
                    close();
                    setMenu({ tool: row.provider, account, label: row.label, x: e.clientX, y: e.clientY });
                  }
                : undefined
            }
            className="flex w-full flex-col gap-1 rounded-md px-3 py-1 text-left hover:bg-[var(--bg-hover)]"
          >
            <SidebarUsageRow row={row} note={note} signsIn={signsIn} />
          </button>
        );
        const line = signsIn ? (
          <span className="relative block w-full">
            {button}
            <button
              type="button"
              aria-label={`Sign in to ${row.label}`}
              onClick={() => void signInToAccount(codex ? "codex" : "claude", host, { id: account, label: row.label })}
              className={`absolute right-3 top-1 text-[var(--text-primary)] underline decoration-[var(--text-muted)] underline-offset-2 hover:decoration-[var(--text-primary)] ${SIGN_IN_TEXT}`}
            >
              {SIGN_IN}
            </button>
          </span>
        ) : (
          button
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
                  <SidebarUsageNoReading provider={row.provider} host={host} />
                </span>
              }
            >
              {line}
            </Tooltip>
          );
        }

        return (
          <div key={row.id} className="contents">
            {line}
            {hovered?.id === row.id && (
              <SidebarRowPopover anchor={hovered.anchor} width={USAGE_POPOVER_WIDTH}>
                <UsageProviderCard
                  data={row.data}
                  now={now}
                  title={row.label}
                  subtitle={subtitle}
                  plan={row.provider === "claude" ? planOf(account) : undefined}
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
      {menu &&
        (menu.tool === "codex" ? (
          <SidebarUsageCodexMenu {...menuProps(menu)} inUse={codexInUse} />
        ) : (
          <SidebarUsageClaudeMenu {...menuProps(menu)} inUse={inUse} />
        ))}
    </div>
  );
}
