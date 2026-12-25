import { useEffect, useState } from "react";
import { toast } from "../notifications/toast";
import { consentChange, consentMembers, listsWaiting } from "../claudePoolConsent";
import { accountLabel } from "../claudePoolText";
import { listPhrase } from "../cronDescribe";
import { updateHostPool } from "../peer/hostClaude";
import { peerSlugOf } from "../peer/markers";
import { sameLoginOf, useAccountsStore } from "../store/accounts";
import { useAppStore } from "../store/app";
import { useClaudePoolStore } from "../store/claudePool";
import { useMachineClaudeStore } from "../store/machineClaude";
import type { ProjectInfo } from "../types";
import { ClaudePoolConsentRow } from "./ClaudePoolConsentRow";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { Modal } from "./ui/Modal";

const SHOWN_PROJECTS = 6;

// Whether `p`, on the machine `machine` (null for this Mac), starts on that
// machine's main accounts.
function followsMainAccounts(p: ProjectInfo, projects: ProjectInfo[], machine: string | null): boolean {
  if (p.isRemote || peerSlugOf(p.name) !== machine) return false;
  const own = p.claudeAccount !== undefined || p.claudeAccounts !== undefined;
  if (own) return p.claudeAccount === undefined && (p.claudeAccounts?.length ?? 0) === 0;
  const parent = p.parentName ? projects.find((q) => q.name === p.parentName) : undefined;
  return !parent || (parent.claudeAccount === undefined && (parent.claudeAccounts?.length ?? 0) === 0);
}

/** Asked before switching is turned on, where the accounts ticked are the ones
 *  that take turns, and whenever an account joins a list: every account must be
 *  the user's own. */
export function ClaudePoolConsentDialog() {
  const request = useClaudePoolStore((s) => s.consentFor);
  const localPool = useClaudePoolStore((s) => s.pool);
  const pool = request?.host?.pool ?? localPool;
  const close = useClaudePoolStore((s) => s.closeConsent);
  const update = useClaudePoolStore((s) => s.update);
  const projects = useAppStore((s) => s.projects);
  const machine = request?.host?.slug ?? null;
  const localStatuses = useAccountsStore((s) => s.statuses);
  const hostStatuses = useMachineClaudeStore((s) => (machine ? s.machines[machine]?.statuses : undefined));
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => setMine({}), [request]);

  if (!request || !pool) return null;

  const turningOn = request.patch.enabled === true;
  const members = consentMembers(request, pool);
  const ticked = members.filter((id) => mine[id]);
  const statuses = (machine ? hostStatuses : localStatuses) ?? {};
  const nameOf = (id: string) => accountLabel(id, pool, request.host?.accounts);
  const affected = turningOn ? projects.filter((p) => followsMainAccounts(p, projects, machine)) : [];
  const full = turningOn && ticked.length >= pool.maxMembers;
  // A project's own list starts too, and would pass over an account that isn't
  // confirmed, onto the main login if nothing else is on it.
  const waiting = listsWaiting(pool, ticked);
  const held = turningOn && ticked.length > 0 && waiting.accounts.length > 0;
  const ready = turningOn ? ticked.length > 0 && !held : members.length > 0 && ticked.length === members.length;

  const confirm = async () => {
    setBusy(true);
    try {
      const change = consentChange(request, pool, ticked);
      if (request.host) await updateHostPool(request.host.slug, change);
      else await update(change);
      close();
      await request.onDone?.();
    } catch (err) {
      // The store reports a change here; one on a paired machine is reported now.
      if (request.host) toast.error(`Couldn't confirm the accounts: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={close}
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[94vh] w-[460px] max-w-[92vw] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <div className="min-h-0 overflow-y-auto">
        <h3 className="mb-2 text-[15px] font-semibold text-[var(--text-primary)]">
          {turningOn ? "Switch between your Claude accounts?" : "Add this account to the list?"}
        </h3>
        <p className="mb-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
          New Claude sessions start on the first account in your list and move to the next one only when an
          account is close to its 5-hour or weekly limit. Sessions already running stay on their account.
        </p>
        <p className="mb-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
          Every account must be yours alone. Anthropic hasn&rsquo;t said whether switching accounts when one
          runs low is allowed, and it can limit or close accounts it believes break its terms. Usage credits or
          a higher plan are Anthropic&rsquo;s supported ways to keep working past a limit.
        </p>
        {turningOn && (
          <p className="mb-2 text-[12.5px] font-medium text-[var(--text-primary)]">
            Tick the ones that are only yours. They take turns, top to bottom.
          </p>
        )}
        <div className="mb-3 divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
          {members.map((id) => {
            const same = sameLoginOf(id, statuses);
            return (
              <ClaudePoolConsentRow
                key={id}
                label={nameOf(id)}
                account={pool.accounts.find((a) => a.id === id)}
                sameAsName={same && nameOf(same)}
                mine={!!mine[id]}
                blocked={full && !mine[id] ? `Up to ${pool.maxMembers} accounts take turns` : undefined}
                onChange={(on) => setMine((m) => ({ ...m, [id]: on }))}
              />
            );
          })}
        </div>
        {full && members.length > ticked.length && (
          <p className="mb-2 text-[11.5px] text-[var(--text-muted)]">
            Up to {pool.maxMembers} accounts take turns. Untick one to pick another.
          </p>
        )}
        {held && (
          <p className="mb-2 text-[11.5px] text-[var(--accent-amber-text)]">
            {listPhrase(waiting.projects.map((name) => displayNameForProjectName(name, projects)))}{" "}
            {waiting.projects.length === 1 ? "has a list of its own" : "have lists of their own"} with{" "}
            {listPhrase(waiting.accounts.map(nameOf))}. Tick {waiting.accounts.length === 1 ? "it" : "them"} too, or
            first confirm {waiting.accounts.length === 1 ? "it" : "them"} under Choose accounts&hellip; in the
            project&rsquo;s menu.
          </p>
        )}
        {affected.length > 0 && (
          <p className="text-[11.5px] text-[var(--text-muted)]">
            Projects that start switching, because they don&rsquo;t have an account of their own:{" "}
            {affected
              .slice(0, SHOWN_PROJECTS)
              .map((p) => displayNameForProjectName(p.name, projects))
              .join(", ")}
            {affected.length > SHOWN_PROJECTS ? ` and ${affected.length - SHOWN_PROJECTS} more` : ""}.
          </p>
        )}
      </div>
      <div className="mt-4 flex shrink-0 justify-end gap-2">
        <button
          type="button"
          onClick={close}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready || busy}
          onClick={() => void confirm()}
          className="rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          {turningOn ? "Turn on" : "Add"}
        </button>
      </div>
    </Modal>
  );
}
